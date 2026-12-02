import json
import math
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..auth import get_current_user, require_admin
from ..database import get_db
from ..models import Notification, RecoveryAction, Server, SystemLog, User
from ..schemas import MaintenanceToggleRequest, ServerActionRequest
from .integrations import compute_freshness, get_host_extras

router = APIRouter(prefix="/api/servers", tags=["Servers"])


def _serialize_server(srv: Server, include_services: bool = False):
    extras = get_host_extras(srv.id)
    data = {
        "id": srv.id,
        "hostname": srv.hostname,
        "display_name": srv.display_name,
        "ip_address": srv.ip_address,
        "private_ip": srv.private_ip,
        "region": srv.region,
        "instance_id": srv.instance_id,
        "instance_type": srv.instance_type,
        "os": srv.os,
        "role": srv.role,
        "status": srv.status,
        "cpu_pct": srv.cpu_pct,
        "ram_used_gb": srv.ram_used_gb,
        "ram_total_gb": srv.ram_total_gb,
        "ram_pct": round((srv.ram_used_gb / srv.ram_total_gb) * 100, 1) if srv.ram_total_gb else 0,
        "disk_used_gb": srv.disk_used_gb,
        "disk_total_gb": srv.disk_total_gb,
        "disk_pct": round((srv.disk_used_gb / srv.disk_total_gb) * 100, 1) if srv.disk_total_gb else 0,
        "disk_details": extras.get("disk_details", ""),
        "cpu_cores": extras.get("cpu_cores"),
        "host_kind": extras.get("host_kind", "docker_container" if srv.region == "docker-local" else "ec2"),
        "speedtest_dl_mbps": extras.get("speedtest_dl_mbps", 0.0),
        "speedtest_latency_ms": extras.get("speedtest_latency_ms", 0.0),
        "link_speed_mbps": extras.get("link_speed_mbps", 0.0),
        "adapter_name": extras.get("adapter_name", ""),
        "speedtest_updated_at": extras.get("speedtest_updated_at", ""),
        "speedtest_source": extras.get("speedtest_source", ""),
        "network_in_mbps": srv.network_in_mbps,
        "network_out_mbps": srv.network_out_mbps,
        "http_response_ms": srv.http_response_ms,
        "uptime_seconds": srv.uptime_seconds,
        "load_avg": srv.load_avg,
        "apache_status": srv.apache_status,
        "ssh_status": srv.ssh_status,
        "puppet_env": srv.puppet_env,
        "puppet_last_run": srv.puppet_last_run,
        "maintenance_mode": srv.maintenance_mode,
        "is_simulated": srv.is_simulated,
        "data_source": compute_freshness(srv.is_simulated, srv.last_live_report_at),
        "updated_at": srv.updated_at.isoformat() if srv.updated_at else None,
    }
    if include_services:
        data["services"] = [
            {
                "id": c.id,
                "service_name": c.service_name,
                "plugin_name": c.plugin_name,
                "state": c.state,
                "output": c.output,
                "response_ms": c.response_ms,
                "check_interval_sec": c.check_interval_sec,
                "last_check": c.last_check.isoformat() if c.last_check else None,
            }
            for c in srv.services
        ]
    return data


@router.get("")
def list_servers(
    status: str = Query("all"),
    search: str = Query(""),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Server)
    if status != "all":
        query = query.filter(Server.status == status)
    if search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            (Server.hostname.ilike(term))
            | (Server.display_name.ilike(term))
            | (Server.ip_address.ilike(term))
            | (Server.region.ilike(term))
        )
    servers = query.order_by(Server.id.asc()).all()
    return {
        "is_simulated": True,
        "servers": [_serialize_server(s, include_services=True) for s in servers],
    }


@router.get("/{server_id}")
def get_server_detail(
    server_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    srv = db.query(Server).filter(Server.id == server_id).first()
    if not srv:
        raise HTTPException(status_code=404, detail="Server not found")

    now = datetime.now(timezone.utc)
    telemetry = []
    for i in range(20):
        ts = now - timedelta(minutes=(19 - i) * 3)
        telemetry.append(
            {
                "time": ts.strftime("%H:%M"),
                "cpu": round(max(4.0, min(98.0, srv.cpu_pct + math.sin(i * 0.6) * 7.5)), 1),
                "ram": round(
                    max(
                        10.0,
                        min(96.0, ((srv.ram_used_gb / max(0.1, srv.ram_total_gb)) * 100) + math.cos(i * 0.4) * 3.5),
                    ),
                    1,
                ),
                "http_ms": round(max(12.0, srv.http_response_ms + math.sin(i * 0.5) * 10.0), 1),
                "net_in": round(max(2.0, srv.network_in_mbps + math.sin(i * 0.45) * 6.0), 1),
                "net_out": round(max(2.0, srv.network_out_mbps + math.cos(i * 0.45) * 5.0), 1),
            }
        )

    cores = [
        {
            "core": f"CPU #{c + 1}",
            "user": round(max(5.0, srv.cpu_pct * 0.62 + (c % 3) * 3.1), 1),
            "system": round(max(2.0, srv.cpu_pct * 0.28 + (c % 2) * 2.4), 1),
            "iowait": round(max(1.0, srv.cpu_pct * 0.1 + (c % 4) * 0.8), 1),
        }
        for c in range(8)
    ]

    recent_logs = (
        db.query(SystemLog)
        .filter(SystemLog.server_hostname == srv.hostname)
        .order_by(SystemLog.timestamp.desc())
        .limit(12)
        .all()
    )

    return {
        "is_simulated": True,
        "server": _serialize_server(srv, include_services=True),
        "telemetry": telemetry,
        "cpu_cores": cores,
        "logs": [
            {
                "id": l.id,
                "timestamp": l.timestamp.isoformat() if l.timestamp else None,
                "level": l.level,
                "source": l.source,
                "message": l.message,
            }
            for l in recent_logs
        ],
    }


@router.post("/{server_id}/maintenance")
def toggle_maintenance(
    server_id: int,
    payload: MaintenanceToggleRequest,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    srv = db.query(Server).filter(Server.id == server_id).first()
    if not srv:
        raise HTTPException(status_code=404, detail="Server not found")

    srv.maintenance_mode = payload.enabled
    if payload.enabled:
        srv.status = "maintenance"
    else:
        srv.status = "degraded" if srv.apache_status == "degraded" else ("offline" if srv.apache_status == "stopped" else "online")

    db.add(
        SystemLog(
            level="INFO",
            source="System",
            server_hostname=srv.hostname,
            message=f"Maintenance mode {'ENABLED' if payload.enabled else 'DISABLED'} by {current_user.email}.",
            details=payload.reason or "",
        )
    )
    db.add(
        Notification(
            title=f"Maintenance {'Enabled' if payload.enabled else 'Ended'}: {srv.hostname}",
            message=f"{current_user.full_name} updated maintenance mode ({payload.reason}).",
            severity="info",
            category="system",
        )
    )
    db.commit()
    db.refresh(srv)
    return {"message": "Maintenance mode updated", "server": _serialize_server(srv, include_services=True)}


@router.post("/{server_id}/action")
def run_server_action(
    server_id: int,
    payload: ServerActionRequest,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    srv = db.query(Server).filter(Server.id == server_id).first()
    if not srv:
        raise HTTPException(status_code=404, detail="Server not found")

    now = datetime.now(timezone.utc)
    if payload.action == "restart_apache":
        srv.apache_status = "active"
        srv.status = "maintenance" if srv.maintenance_mode else "online"
        srv.http_response_ms = 36.0
        srv.cpu_pct = min(srv.cpu_pct, 36.0)
        for chk in srv.services:
            if chk.service_name == "Apache HTTP Service":
                chk.state = "OK"
                chk.output = "HTTP OK: HTTP/1.1 200 OK - Apache restarted cleanly (demo)"
                chk.response_ms = 36.0
                chk.last_check = now
        playbook = "recover_apache.yml"
        msg = f"Executed simulated Ansible restart of apache2 on {srv.hostname}."
    elif payload.action == "restart_ssh":
        srv.ssh_status = "active"
        for chk in srv.services:
            if chk.service_name == "OpenSSH Daemon":
                chk.state = "OK"
                chk.output = "SSH OK - OpenSSH_9.6p1 verified after restart (demo)"
                chk.last_check = now
        playbook = "restart_ssh.yml"
        msg = f"Executed simulated Ansible restart of ssh on {srv.hostname}."
    elif payload.action == "puppet_run":
        srv.puppet_last_run = "just now"
        for chk in srv.services:
            if chk.service_name == "Puppet Agent Compliance":
                chk.state = "OK"
                chk.output = f"OK - Puppet catalog applied cleanly ({srv.puppet_env}, just now)"
                chk.last_check = now
        playbook = "verify_puppet_state.yml"
        msg = f"Simulated Puppet agent convergence run on {srv.hostname}."
    elif payload.action == "health_check":
        for chk in srv.services:
            chk.last_check = now
        playbook = "nagios_active_check"
        msg = f"Executed simulated Nagios active check probe on {srv.hostname}."
    else:
        raise HTTPException(status_code=400, detail="Unsupported server action")

    run_count = db.query(RecoveryAction).count() + 9043
    if payload.action in ("restart_apache", "restart_ssh", "puppet_run"):
        db.add(
            RecoveryAction(
                run_id=f"REC-{run_count}",
                server_id=srv.id,
                server_hostname=srv.hostname,
                playbook_name=playbook,
                trigger_source="Operator Console (Demo)",
                status="SUCCESS",
                steps_json=json.dumps(
                    [
                        {"step": f"Operator {current_user.email} initiated {playbook}", "status": "done", "duration": "0.3s"},
                        {"step": f"Executed approved task on {srv.hostname}", "status": "done", "duration": "1.8s"},
                        {"step": "Post-action Nagios verification passed", "status": "done", "duration": "0.6s"},
                    ]
                ),
                command_output=f"PLAY RECAP (SIMULATED): {srv.hostname} : ok=3 changed=1 unreachable=0 failed=0",
                duration_ms=2700,
                verified=True,
                triggered_by=current_user.email,
            )
        )

    db.add(
        SystemLog(
            level="SUCCESS",
            source="Ansible" if payload.action != "health_check" else "Nagios",
            server_hostname=srv.hostname,
            message=msg,
        )
    )
    db.commit()
    db.refresh(srv)
    return {"message": msg, "server": _serialize_server(srv, include_services=True)}
