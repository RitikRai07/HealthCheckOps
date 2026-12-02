import json
import re
import threading
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..adapters import (
    get_ansible_overview,
    get_nagios_overview,
    get_puppet_overview,
    get_terraform_overview,
)
from ..auth import get_current_user
from ..config import AGENT_SHARED_KEY, RUNTIME_MODE, STALE_AFTER_SECONDS
from ..database import get_db
from ..models import Incident, MetricSample, Notification, PuppetReport, Server, ServiceCheck, SystemLog, User
from ..services.recovery_engine import ANSIBLE_INVENTORY, execute_controlled_recovery, get_guardrail_settings

router = APIRouter(prefix="/api/integrations", tags=["DevOps Integrations"])
_nagios_ingest_lock = threading.Lock()
_last_inc_num = 0
_host_extras_lock = threading.Lock()
_host_extras: dict[int, dict] = {}
_live_containers: list[dict] = []
_telemetry_cond = threading.Condition()
_telemetry_seq = 0


def notify_telemetry_listeners() -> None:
    global _telemetry_seq
    with _telemetry_cond:
        _telemetry_seq += 1
        _telemetry_cond.notify_all()


def wait_for_telemetry_update(last_seq: int, timeout: float = 1.2) -> int:
    with _telemetry_cond:
        if _telemetry_seq == last_seq:
            _telemetry_cond.wait(timeout=timeout)
        return _telemetry_seq


def get_host_extras(server_id: int) -> dict:
    with _host_extras_lock:
        return dict(_host_extras.get(server_id, {}))


def get_live_containers() -> list[dict]:
    with _host_extras_lock:
        return list(_live_containers)


def _record_metric_sample(db: Session, srv: Server) -> None:
    ram_pct = round((srv.ram_used_gb / srv.ram_total_gb) * 100.0, 1) if srv.ram_total_gb else 0.0
    disk_pct = round((srv.disk_used_gb / srv.disk_total_gb) * 100.0, 1) if srv.disk_total_gb else 0.0
    db.add(
        MetricSample(
            server_id=srv.id,
            server_hostname=srv.hostname,
            cpu_pct=round(srv.cpu_pct, 1),
            ram_pct=ram_pct,
            disk_pct=disk_pct,
            http_ms=round(srv.http_response_ms, 1),
            network_in_mbps=round(srv.network_in_mbps, 2),
            network_out_mbps=round(srv.network_out_mbps, 2),
            is_simulated=False,
        )
    )
    db.flush()
    old_ids = (
        db.query(MetricSample.id)
        .filter(MetricSample.server_id == srv.id)
        .order_by(MetricSample.recorded_at.desc(), MetricSample.id.desc())
        .offset(360)
        .all()
    )
    if old_ids:
        db.query(MetricSample).filter(MetricSample.id.in_([r[0] for r in old_ids])).delete(synchronize_session=False)


class HostIngestPayload(BaseModel):
    hostname: str
    display_name: str = ""
    os: str = "Windows 11"
    role: str = "Physical Windows Laptop"
    ip_address: str = "127.0.0.1"
    cpu_pct: float = 0.0
    cpu_cores: int = 8
    ram_used_gb: float = 0.0
    ram_total_gb: float = 16.0
    disk_used_gb: float = 0.0
    disk_total_gb: float = 256.0
    disk_details: str = ""
    network_in_mbps: float = 0.0
    network_out_mbps: float = 0.0
    http_response_ms: float = 0.0
    uptime_seconds: int = 0
    load_avg: str = ""
    speedtest_dl_mbps: float = 0.0
    speedtest_latency_ms: float = 0.0
    link_speed_mbps: float = 0.0
    adapter_name: str = ""
    speedtest_updated_at: str = ""
    speedtest_source: str = ""
    process_count: int = 0
    top_processes: List[dict] = []
    containers: List[dict] = []
    per_core: List[dict] = []


class PuppetReportIngest(BaseModel):
    hostname: str
    environment: str = "production"
    status: str = "unchanged"  # unchanged | changed | failed
    changed_resources: int = 0
    failed_resources: int = 0
    total_resources: int = 0
    config_version: str = ""
    drift_details: List[str] = []
    errors: List[str] = []


class NagiosIngestPayload(BaseModel):
    hostname: str
    service_name: str
    state: str  # OK | WARNING | CRITICAL | UNKNOWN
    state_type: str = "HARD"  # SOFT | HARD
    attempt: int = 1
    output: str = ""
    perfdata: str = ""
    trigger_recovery: bool = False
    environment_type: str = "docker_container"  # docker_container | aws_ec2 | simulated


def _verify_agent_or_admin(
    x_healthcheckops_agent_key: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    if x_healthcheckops_agent_key and x_healthcheckops_agent_key == AGENT_SHARED_KEY:
        return "agent"
    if authorization and authorization.lower().startswith("bearer "):
        from fastapi.security import HTTPAuthorizationCredentials
        from ..auth import get_current_user as _get_user

        creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=authorization.split(" ", 1)[1])
        user = _get_user(creds, db)
        if user.role == "admin":
            return user.email
    raise HTTPException(status_code=403, detail="Valid agent key or admin token required")


def compute_freshness(is_simulated: bool, last_dt: Optional[datetime]) -> str:
    if is_simulated:
        return "simulated"
    if not last_dt:
        return "unavailable"
    ts = last_dt if last_dt.tzinfo else last_dt.replace(tzinfo=timezone.utc)
    age = (datetime.now(timezone.utc) - ts).total_seconds()
    return "live" if age <= STALE_AFTER_SECONDS else "stale"


def _parse_perfdata(perfdata: str) -> dict[str, float]:
    parsed: dict[str, float] = {}
    for key, pattern in (
        ("cpu", r"cpu=([\d.]+)"),
        ("ram", r"ram=([\d.]+)"),
        ("ram_used_gb", r"ram_used_gb=([\d.]+)"),
        ("ram_total_gb", r"ram_total_gb=([\d.]+)"),
        ("disk", r"disk=([\d.]+)"),
        ("disk_used_gb", r"disk_used_gb=([\d.]+)"),
        ("disk_total_gb", r"disk_total_gb=([\d.]+)"),
        ("net_in", r"net_in=([\d.]+)"),
        ("net_out", r"net_out=([\d.]+)"),
        ("response_ms", r"response_ms=([\d.]+)"),
        ("uptime_s", r"uptime_s=([\d.]+)"),
    ):
        m = re.search(pattern, perfdata)
        if m:
            parsed[key] = float(m.group(1))
    return parsed


@router.get("/status")
def integration_status(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    servers = db.query(Server).all()
    reports = db.query(PuppetReport).order_by(PuppetReport.reported_at.desc()).all()
    guardrails = get_guardrail_settings(db)

    live_servers = [s for s in servers if not s.is_simulated]
    live_fresh = sum(1 for s in live_servers if compute_freshness(False, s.last_live_report_at) == "live")
    stale_cnt = sum(1 for s in live_servers if compute_freshness(False, s.last_live_report_at) == "stale")
    live_puppet = sum(1 for r in reports if r.data_source == "live")

    return {
        "runtime_mode": RUNTIME_MODE,
        "overall_data_mode": "live" if live_fresh > 0 else ("stale" if stale_cnt > 0 else "simulated"),
        "container_telemetry_notice": (
            "Docker Container Mode: metrics reflect container telemetry (not physical laptop hardware)."
            if RUNTIME_MODE == "docker"
            else "Demo / Blueprint Mode"
        ),
        "counts": {
            "live": live_fresh,
            "stale": stale_cnt,
            "unavailable": 0 if live_servers else 1,
            "simulated": sum(1 for s in servers if s.is_simulated),
        },
        "tools": {
            "terraform": {
                "state": "blueprint_ready",
                "inventory_generated": ANSIBLE_INVENTORY.exists(),
                "aws_deployed": ANSIBLE_INVENTORY.exists(),
            },
            "puppet": {
                "state": "live" if live_puppet > 0 else "simulated_demo",
                "live_reports": live_puppet,
                "total_reports": len(reports),
                "puppet_paused": guardrails["puppet_coordination_paused"],
            },
            "nagios": {
                "state": "live" if live_fresh > 0 else ("stale" if stale_cnt > 0 else "simulated_demo"),
                "live_hosts": live_fresh,
                "stale_hosts": stale_cnt,
            },
            "ansible": {
                "state": "live_ready" if guardrails["ansible_binary_available"] and guardrails["ansible_inventory_present"] else "unavailable_waiting_infra",
                "ansible_binary_available": guardrails["ansible_binary_available"],
                "ansible_inventory_present": guardrails["ansible_inventory_present"],
                "approval_mode": guardrails["recovery_approval_mode"],
            },
        },
    }


@router.get("/terraform")
def terraform_info(current_user: User = Depends(get_current_user)):
    data = get_terraform_overview()
    data["inventory_generated"] = ANSIBLE_INVENTORY.exists()
    return data


@router.get("/puppet")
def puppet_info(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = get_puppet_overview()
    servers = db.query(Server).all()
    reports = db.query(PuppetReport).order_by(PuppetReport.reported_at.desc()).limit(25).all()
    has_live = any(r.data_source == "live" for r in reports)
    if has_live:
        data["data_mode"] = "live"
        data["live_infrastructure_connected"] = True

    data["nodes"] = [
        {
            "hostname": s.hostname,
            "environment": s.puppet_env,
            "last_run": s.puppet_last_run,
            "status": "compliant" if s.status != "offline" else "unresponsive",
            "apache_status": s.apache_status,
            "freshness": compute_freshness(s.is_simulated, s.last_live_report_at),
        }
        for s in servers
    ]
    data["reports"] = [
        {
            "id": r.id,
            "hostname": r.hostname,
            "environment": r.environment,
            "status": r.status,
            "changed_resources": r.changed_resources,
            "failed_resources": r.failed_resources,
            "total_resources": r.total_resources,
            "config_version": r.config_version,
            "drift_details": json.loads(r.drift_details_json or "[]"),
            "errors": json.loads(r.errors_json or "[]"),
            "data_source": r.data_source,
            "reported_at": r.reported_at.isoformat() if r.reported_at else None,
        }
        for r in reports
    ]
    return data


@router.post("/puppet/report")
def ingest_puppet_report(
    payload: PuppetReportIngest,
    caller: str = Depends(_verify_agent_or_admin),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    report = PuppetReport(
        hostname=payload.hostname,
        environment=payload.environment,
        status=payload.status,
        changed_resources=payload.changed_resources,
        failed_resources=payload.failed_resources,
        total_resources=payload.total_resources,
        config_version=payload.config_version,
        drift_details_json=json.dumps(payload.drift_details),
        errors_json=json.dumps(payload.errors),
        data_source="live",
        reported_at=now,
    )
    db.add(report)

    short_host = payload.hostname.split(".")[0]
    srv = (
        db.query(Server)
        .filter((Server.hostname == payload.hostname) | (Server.hostname == short_host))
        .first()
    )
    if srv:
        srv.puppet_env = payload.environment
        srv.puppet_last_run = "just now"
        srv.is_simulated = False
        srv.data_source = "live"
        srv.last_live_report_at = now
        for chk in srv.services:
            if chk.service_name == "Puppet Agent Compliance":
                chk.state = "CRITICAL" if payload.failed_resources > 0 else ("WARNING" if payload.changed_resources > 0 else "OK")
                chk.output = f"LIVE Puppet ({payload.status}): changed={payload.changed_resources}, failed={payload.failed_resources}"
                chk.last_check = now
                chk.is_simulated = False

    db.add(
        SystemLog(
            level="ERROR" if payload.failed_resources > 0 else ("WARN" if payload.changed_resources > 0 else "INFO"),
            source="Puppet",
            server_hostname=payload.hostname,
            message=f"LIVE Puppet catalog report ({payload.status}): changed={payload.changed_resources}, failed={payload.failed_resources}.",
            details="; ".join(payload.drift_details or payload.errors) or None,
            is_simulated=False,
        )
    )
    if payload.failed_resources > 0:
        db.add(
            Notification(
                title=f"Puppet Catalog Failed: {payload.hostname}",
                message=f"{payload.failed_resources} resources failed during Puppet run.",
                severity="critical",
                category="puppet",
            )
        )
    db.commit()
    return {"status": "ingested", "report_id": report.id, "data_source": "live", "ingested_by": caller}


@router.get("/nagios")
def nagios_info(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = get_nagios_overview()
    checks = db.query(ServiceCheck).all()
    servers_by_id = {s.id: s for s in db.query(Server).all()}
    has_live = any(not c.is_simulated for c in checks)
    if has_live:
        data["data_mode"] = "live"
        data["live_infrastructure_connected"] = True

    data["checks"] = [
        {
            "id": c.id,
            "hostname": servers_by_id[c.server_id].hostname if c.server_id in servers_by_id else "unknown",
            "service_name": c.service_name,
            "plugin_name": c.plugin_name,
            "state": c.state,
            "output": c.output,
            "response_ms": c.response_ms,
            "last_check": c.last_check.isoformat() if c.last_check else None,
            "freshness": compute_freshness(c.is_simulated, c.last_check),
        }
        for c in checks
    ]
    return data


@router.post("/nagios/ingest")
def ingest_nagios_telemetry(
    payload: NagiosIngestPayload,
    caller: str = Depends(_verify_agent_or_admin),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    srv = db.query(Server).filter(Server.hostname == payload.hostname).first()
    if not srv:
        srv = Server(
            hostname=payload.hostname,
            display_name=f"Live Node {payload.hostname}",
            ip_address="0.0.0.0",
            private_ip="10.24.1.99",
            region="ap-south-1",
            instance_id="live-agent",
            is_simulated=False,
            data_source="live",
            last_live_report_at=now,
        )
        db.add(srv)
        db.flush()

    perf = _parse_perfdata(payload.perfdata)
    if "cpu" in perf:
        srv.cpu_pct = perf["cpu"]
    if "ram_total_gb" in perf:
        srv.ram_total_gb = perf["ram_total_gb"]
    if "ram_used_gb" in perf:
        srv.ram_used_gb = perf["ram_used_gb"]
    if "disk_total_gb" in perf and perf["disk_total_gb"] > 0:
        srv.disk_total_gb = perf["disk_total_gb"]
    if "disk_used_gb" in perf:
        srv.disk_used_gb = perf["disk_used_gb"]
    elif "disk" in perf:
        if srv.disk_total_gb <= 0:
            srv.disk_total_gb = 100.0
        srv.disk_used_gb = round((perf["disk"] / 100.0) * srv.disk_total_gb, 1)
    if "net_in" in perf:
        srv.network_in_mbps = perf["net_in"]
    if "net_out" in perf:
        srv.network_out_mbps = perf["net_out"]
    if "response_ms" in perf:
        srv.http_response_ms = perf["response_ms"]
    if "uptime_s" in perf:
        srv.uptime_seconds = int(perf["uptime_s"])

    srv.is_simulated = False
    srv.data_source = "live"
    srv.last_live_report_at = now
    if "cpu" in perf or "ram" in perf or "net_in" in perf:
        _record_metric_sample(db, srv)
    if "apache" in payload.service_name.lower() or "http" in payload.service_name.lower():
        srv.apache_status = "active" if payload.state == "OK" else ("stopped" if payload.state == "CRITICAL" else "degraded")
        if not srv.maintenance_mode:
            srv.status = "online" if payload.state == "OK" else ("offline" if payload.state == "CRITICAL" else "degraded")
    elif "ssh" in payload.service_name.lower():
        srv.ssh_status = "active" if payload.state == "OK" else "stopped"

    chk = (
        db.query(ServiceCheck)
        .filter(ServiceCheck.server_id == srv.id, ServiceCheck.service_name == payload.service_name)
        .first()
    )
    if not chk:
        chk = ServiceCheck(
            server_id=srv.id,
            service_name=payload.service_name,
            plugin_name="nagios_live_ingest",
            output=payload.output,
            state=payload.state,
            response_ms=perf.get("response_ms", 0.0),
            last_check=now,
            is_simulated=False,
        )
        db.add(chk)
    else:
        chk.state = payload.state
        chk.output = payload.output
        chk.response_ms = perf.get("response_ms", chk.response_ms)
        chk.last_check = now
        chk.is_simulated = False

    incident_created = None
    recovery_result = None

    if payload.state == "OK":
        open_incs = (
            db.query(Incident)
            .filter(
                Incident.server_id == srv.id,
                Incident.service_name == payload.service_name,
                Incident.status != "RESOLVED",
            )
            .all()
        )
        for open_inc in open_incs:
            open_inc.status = "RESOLVED"
            open_inc.resolved_at = now
            if open_inc.detected_at:
                det = open_inc.detected_at if open_inc.detected_at.tzinfo else open_inc.detected_at.replace(tzinfo=timezone.utc)
                open_inc.mttr_seconds = max(1, int((now - det).total_seconds()))
            db.add(
                SystemLog(
                    level="SUCCESS",
                    source="Nagios",
                    server_hostname=srv.hostname,
                    message=f"Nagios confirmed recovery: {open_inc.code} ({payload.service_name}) returned to OK.",
                    is_simulated=False,
                )
            )
    elif payload.state == "CRITICAL" and payload.state_type == "HARD":
        global _last_inc_num
        with _nagios_ingest_lock:
            existing_inc = (
                db.query(Incident)
                .filter(
                    Incident.server_id == srv.id,
                    Incident.service_name == payload.service_name,
                    Incident.status != "RESOLVED",
                )
                .order_by(Incident.detected_at.desc())
                .first()
            )
            if existing_inc:
                inc = existing_inc
            else:
                next_num = max(2402 + (db.query(func.max(Incident.id)).scalar() or 0), _last_inc_num + 1)
                while db.query(Incident).filter(Incident.code == f"INC-{next_num}").first():
                    next_num += 1
                _last_inc_num = next_num
                code = f"INC-{next_num}"
                inc = Incident(
                    code=code,
                    server_id=srv.id,
                    server_hostname=srv.hostname,
                    service_name=payload.service_name,
                    severity="CRITICAL",
                    status="TRIGGERED",
                    response_mode="Nagios Event-Handler -> Guarded Ansible",
                    title=f"[LIVE] {payload.service_name} CRITICAL on {srv.hostname}",
                    description=payload.output or "Nagios HARD CRITICAL alert received.",
                    detected_at=now,
                    is_simulated=False,
                )
                db.add(inc)
                db.commit()
                db.refresh(inc)
        incident_created = inc.code

        if payload.trigger_recovery and not srv.maintenance_mode:
            playbook = "recover_apache.yml" if "apache" in payload.service_name.lower() or "http" in payload.service_name.lower() else "restart_ssh.yml"
            try:
                res = execute_controlled_recovery(
                    db=db,
                    server=srv,
                    playbook_name=playbook,
                    trigger_source="Nagios Restricted Event Handler (Live)",
                    triggered_by="nagios-event-handler",
                    incident_id=inc.id,
                    bypass_approval=False,
                    simulation_mode=False,
                )
                recovery_result = {
                    "run_id": res["action"].run_id,
                    "status": res["action"].status,
                    "queued_for_approval": res["queued_for_approval"],
                }
            except RuntimeError as e:
                recovery_result = {"blocked": True, "reason": str(e)}

    db.add(
        SystemLog(
            level="ERROR" if payload.state == "CRITICAL" else ("WARN" if payload.state == "WARNING" else "INFO"),
            source="Nagios",
            server_hostname=srv.hostname,
            message=f"LIVE Nagios [{payload.state}/{payload.state_type}] {payload.service_name}: {payload.output}",
            is_simulated=False,
        )
    )
    db.commit()
    notify_telemetry_listeners()
    return {
        "status": "ingested",
        "data_source": "live",
        "server": srv.hostname,
        "incident_code": incident_created,
        "recovery": recovery_result,
        "ingested_by": caller,
    }


def _upsert_service_check(
    db: Session,
    server_id: int,
    service_name: str,
    plugin_name: str,
    state: str,
    output: str,
    response_ms: float,
    now: datetime,
) -> None:
    chk = (
        db.query(ServiceCheck)
        .filter(ServiceCheck.server_id == server_id, ServiceCheck.service_name == service_name)
        .first()
    )
    if not chk:
        db.add(
            ServiceCheck(
                server_id=server_id,
                service_name=service_name,
                plugin_name=plugin_name,
                output=output,
                state=state,
                response_ms=response_ms,
                check_interval_sec=5,
                last_check=now,
                is_simulated=False,
            )
        )
    else:
        chk.state = state
        chk.output = output
        chk.response_ms = response_ms
        chk.last_check = now
        chk.is_simulated = False


@router.post("/host/ingest")
def ingest_host_telemetry(
    payload: HostIngestPayload,
    caller: str = Depends(_verify_agent_or_admin),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    hostname = payload.hostname.strip()
    srv = db.query(Server).filter(Server.hostname == hostname).first()
    if not srv:
        srv = Server(
            hostname=hostname,
            display_name=payload.display_name or f"Windows Laptop ({hostname})",
            ip_address=payload.ip_address or "127.0.0.1",
            private_ip="host.docker.internal",
            region="local-windows",
            instance_id=f"win-host-{hostname.lower()}",
            instance_type=f"{payload.cpu_cores} vCPU • {round(payload.ram_total_gb, 1)}GB RAM",
            os=payload.os,
            role=payload.role,
            apache_status="host",
            ssh_status="local",
            puppet_env="host-os",
            puppet_last_run="live-agent",
            is_simulated=False,
            data_source="live",
            last_live_report_at=now,
        )
        db.add(srv)
        db.flush()

    srv.display_name = payload.display_name or srv.display_name
    srv.os = payload.os or srv.os
    srv.role = payload.role or srv.role
    srv.region = "local-windows"
    srv.instance_type = f"{payload.cpu_cores} vCPU • {round(payload.ram_total_gb, 1)}GB RAM"
    srv.cpu_pct = round(payload.cpu_pct, 1)
    srv.ram_used_gb = round(payload.ram_used_gb, 2)
    srv.ram_total_gb = round(max(0.1, payload.ram_total_gb), 2)
    srv.disk_used_gb = round(payload.disk_used_gb, 2)
    srv.disk_total_gb = round(max(0.1, payload.disk_total_gb), 2)
    srv.network_in_mbps = round(payload.network_in_mbps, 2)
    srv.network_out_mbps = round(payload.network_out_mbps, 2)
    srv.http_response_ms = round(payload.http_response_ms, 1)
    srv.uptime_seconds = int(payload.uptime_seconds)
    srv.load_avg = payload.load_avg or f"{payload.cpu_pct}% across {payload.cpu_cores} cores"
    srv.status = "online"
    srv.is_simulated = False
    srv.data_source = "live"
    srv.last_live_report_at = now

    with _host_extras_lock:
        global _live_containers
        _host_extras[srv.id] = {
            "host_kind": "windows_host",
            "cpu_cores": payload.cpu_cores,
            "disk_details": payload.disk_details,
            "speedtest_dl_mbps": payload.speedtest_dl_mbps,
            "speedtest_latency_ms": payload.speedtest_latency_ms,
            "link_speed_mbps": payload.link_speed_mbps,
            "adapter_name": payload.adapter_name,
            "speedtest_updated_at": payload.speedtest_updated_at,
            "speedtest_source": payload.speedtest_source,
            "process_count": payload.process_count,
            "top_processes": payload.top_processes,
            "per_core": payload.per_core,
        }
        if payload.containers:
            _live_containers = list(payload.containers)

    ram_pct = round((srv.ram_used_gb / srv.ram_total_gb) * 100, 1)
    disk_pct = round((srv.disk_used_gb / srv.disk_total_gb) * 100, 1)
    _upsert_service_check(
        db,
        srv.id,
        "Laptop CPU & Memory",
        "windows_host_agent",
        "WARNING" if (srv.cpu_pct >= 85 or ram_pct >= 92) else "OK",
        f"CPU={srv.cpu_pct}% ({payload.cpu_cores} cores), RAM={ram_pct}% ({srv.ram_used_gb}/{srv.ram_total_gb} GB)",
        srv.http_response_ms,
        now,
    )
    _upsert_service_check(
        db,
        srv.id,
        "Laptop ROM / Disk Storage",
        "windows_host_agent",
        "WARNING" if disk_pct >= 90 else "OK",
        f"Disk={disk_pct}% ({srv.disk_used_gb}/{srv.disk_total_gb} GB) {payload.disk_details}".strip()[:250],
        0.0,
        now,
    )
    _upsert_service_check(
        db,
        srv.id,
        "Laptop Network Link",
        "windows_host_agent",
        "OK",
        f"RX={srv.network_in_mbps} Mbps, TX={srv.network_out_mbps} Mbps",
        srv.http_response_ms,
        now,
    )
    _record_metric_sample(db, srv)
    db.commit()
    notify_telemetry_listeners()
    return {"status": "ingested", "server_id": srv.id, "hostname": srv.hostname, "ingested_by": caller}


@router.get("/containers")
def list_live_containers(current_user: User = Depends(get_current_user)):
    containers = get_live_containers()
    return {
        "total": len(containers),
        "running": sum(1 for c in containers if c.get("running")),
        "containers": containers,
    }


@router.get("/ansible")
def ansible_info(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = get_ansible_overview()
    servers = db.query(Server).all()
    guardrails = get_guardrail_settings(db)
    if guardrails["ansible_binary_available"] and guardrails["ansible_inventory_present"]:
        data["data_mode"] = "live"
        data["live_infrastructure_connected"] = True
    data["guardrails"] = guardrails
    data["inventory"] = [
        {
            "hostname": s.hostname,
            "ip_address": s.ip_address,
            "private_ip": s.private_ip,
            "group": "web_servers" if ("web" in s.hostname or "app" in s.hostname) else ("controllers" if "ctrl" in s.hostname else "managed"),
            "ssh_status": s.ssh_status,
            "freshness": compute_freshness(s.is_simulated, s.last_live_report_at),
        }
        for s in servers
    ]
    return data
