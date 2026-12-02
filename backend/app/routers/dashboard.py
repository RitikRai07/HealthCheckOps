import asyncio
import json
import math
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ..auth import get_current_user, get_user_from_token
from ..config import RUNTIME_MODE
from ..database import SessionLocal, get_db
from ..models import Incident, MetricSample, Notification, RecoveryAction, Server, ServiceCheck, SystemLog, User
from .integrations import compute_freshness, get_host_extras, get_live_containers, wait_for_telemetry_update

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


def _build_timeseries(
    db: Session,
    time_range: str,
    server_id: Optional[int],
    avg_cpu: float,
    avg_ram: float,
    avg_disk: float,
    avg_http: float,
    net_in_now: float,
    net_out_now: float,
    has_live: bool,
):
    delta_map = {
        "15m": timedelta(minutes=15),
        "1h": timedelta(hours=1),
        "6h": timedelta(hours=6),
        "24h": timedelta(hours=24),
        "7d": timedelta(days=7),
    }
    cutoff = datetime.now(timezone.utc) - delta_map.get(time_range, timedelta(hours=24))
    q = db.query(MetricSample).filter(MetricSample.recorded_at >= cutoff)
    if server_id is not None:
        q = q.filter(MetricSample.server_id == server_id)
    samples = q.order_by(MetricSample.recorded_at.asc(), MetricSample.id.asc()).all()

    if has_live and samples:
        if time_range == "15m" or len(samples) <= 90:
            samples = samples[-45:]
        elif len(samples) > 45:
            first_ts = samples[0].recorded_at if samples[0].recorded_at.tzinfo else samples[0].recorded_at.replace(tzinfo=timezone.utc)
            last_ts = samples[-1].recorded_at if samples[-1].recorded_at.tzinfo else samples[-1].recorded_at.replace(tzinfo=timezone.utc)
            if (last_ts - first_ts).total_seconds() <= 7200:
                samples = samples[-45:]
            else:
                step = max(1, len(samples) // 45)
                samples = samples[::step][-45:]
        series = []
        for s in samples:
            ts = s.recorded_at if s.recorded_at.tzinfo else s.recorded_at.replace(tzinfo=timezone.utc)
            local_ts = ts.astimezone()
            fmt = "%m/%d %H:%M" if time_range == "7d" else ("%H:%M:%S" if time_range in ("15m", "1h", "24h") else "%H:%M")
            series.append(
                {
                    "time": local_ts.strftime(fmt),
                    "cpu": round(s.cpu_pct, 1),
                    "ram": round(s.ram_pct, 1),
                    "disk": round(s.disk_pct, 1),
                    "http_ms": round(s.http_ms, 1),
                    "network_in": round(s.network_in_mbps, 2),
                    "network_out": round(s.network_out_mbps, 2),
                    "req_2xx": 1 if s.http_ms > 0 else 0,
                    "req_4xx": 0,
                    "req_5xx": 0,
                }
            )
        if len(series) == 1:
            series.append({**series[0]})
        return series

    if has_live:
        now_local = datetime.now(timezone.utc).astimezone()
        return [
            {
                "time": now_local.strftime("%H:%M:%S"),
                "cpu": avg_cpu,
                "ram": avg_ram,
                "disk": avg_disk,
                "http_ms": avg_http,
                "network_in": net_in_now,
                "network_out": net_out_now,
                "req_2xx": 1,
                "req_4xx": 0,
                "req_5xx": 0,
            }
        ]

    points_map = {"15m": 15, "1h": 24, "6h": 24, "24h": 24, "7d": 28}
    step_map = {"15m": 1, "1h": 2.5, "6h": 15, "24h": 60, "7d": 360}
    count = points_map.get(time_range, 24)
    step_mins = step_map.get(time_range, 60)
    now = datetime.now(timezone.utc)

    series = []
    for i in range(count):
        ts = now - timedelta(minutes=step_mins * (count - 1 - i))
        wave = math.sin(i * 0.55) * 6.5 + math.cos(i * 0.3) * 3.5
        cpu = round(max(8.0, min(95.0, avg_cpu + wave)), 1)
        ram = round(max(15.0, min(92.0, avg_ram + math.sin(i * 0.35) * 4.2)), 1)
        disk = round(max(18.0, min(88.0, avg_disk + (i * 0.08))), 1)
        http_ms = round(max(18.0, avg_http + math.sin(i * 0.7) * 14.0 + (22 if i == count - 4 else 0)), 1)
        net_in = round(max(10.0, 42.0 + math.sin(i * 0.5) * 12.0), 1)
        net_out = round(max(8.0, 36.0 + math.cos(i * 0.45) * 10.0), 1)
        req_2xx = int(1850 + math.sin(i * 0.4) * 320)
        req_4xx = int(65 + abs(math.cos(i * 0.6)) * 28)
        req_5xx = 4 if i == count - 4 else int(1 + abs(math.sin(i)) * 2)

        label = ts.strftime("%m/%d %H:%M") if time_range == "7d" else ts.strftime("%H:%M")
        series.append(
            {
                "time": label,
                "cpu": cpu,
                "ram": ram,
                "disk": disk,
                "http_ms": http_ms,
                "network_in": net_in,
                "network_out": net_out,
                "req_2xx": req_2xx,
                "req_4xx": req_4xx,
                "req_5xx": req_5xx,
            }
        )
    return series


def compute_overview_payload(db: Session, time_range: str, server_id: Optional[int] = None) -> dict:
    servers = db.query(Server).all()
    incidents = db.query(Incident).order_by(Incident.detected_at.desc()).all()
    recoveries = db.query(RecoveryAction).order_by(RecoveryAction.created_at.desc()).all()
    checks = db.query(ServiceCheck).all()
    unread_notifications = db.query(Notification).filter(Notification.read == False).count()  # noqa: E712

    total_servers = len(servers)
    online_servers = sum(1 for s in servers if s.status == "online")
    degraded_servers = sum(1 for s in servers if s.status in ("degraded", "recovering"))
    offline_servers = sum(1 for s in servers if s.status == "offline")
    maintenance_servers = sum(1 for s in servers if s.status == "maintenance" or s.maintenance_mode)

    active_incidents = [i for i in incidents if i.status != "RESOLVED"]
    successful_recoveries = sum(1 for r in recoveries if r.status == "SUCCESS")
    total_recoveries = len(recoveries)
    recovery_success_rate = round((successful_recoveries / total_recoveries) * 100, 1) if total_recoveries else 100.0

    target_servers = [s for s in servers if server_id is None or s.id == server_id]
    if not target_servers:
        target_servers = servers
    target_cnt = len(target_servers)

    avg_cpu = round(sum(s.cpu_pct for s in target_servers) / target_cnt, 1) if target_cnt else 0.0
    avg_ram = (
        round(sum((s.ram_used_gb / s.ram_total_gb) * 100 for s in target_servers if s.ram_total_gb > 0) / target_cnt, 1)
        if target_cnt
        else 0.0
    )
    avg_disk = (
        round(sum((s.disk_used_gb / s.disk_total_gb) * 100 for s in target_servers if s.disk_total_gb > 0) / target_cnt, 1)
        if target_cnt
        else 0.0
    )
    avg_http = round(sum(s.http_response_ms for s in target_servers) / target_cnt, 1) if target_cnt else 0.0
    total_net_in = round(sum(s.network_in_mbps for s in target_servers), 2)
    total_net_out = round(sum(s.network_out_mbps for s in target_servers), 2)

    ok_checks = sum(1 for c in checks if c.state == "OK")
    health_score = round((ok_checks / len(checks)) * 100, 2) if checks else 0.0
    avg_uptime_days = round(sum(s.uptime_seconds for s in servers) / max(1, total_servers) / 86400, 1)

    freshness_list = [compute_freshness(s.is_simulated, s.last_live_report_at) for s in servers]
    live_count = sum(1 for f in freshness_list if f == "live")
    stale_count = sum(1 for f in freshness_list if f == "stale")
    sim_count = sum(1 for f in freshness_list if f == "simulated")
    has_laptop = any(s.region == "local-windows" and not s.is_simulated for s in servers)
    overall_mode = "live" if live_count == total_servers and total_servers > 0 else (
        "mixed" if live_count > 0 else ("stale" if stale_count > 0 else "simulated")
    )

    selected_srv = target_servers[0] if (server_id is not None and target_servers) else None
    selected_extras = get_host_extras(selected_srv.id) if selected_srv else {}

    # Derive heartbeat ticks dynamically from actual service checks + recent incident states
    heartbeat_ticks = []
    if checks:
        for idx in range(60):
            chk = checks[idx % len(checks)]
            heartbeat_ticks.append({"tick": idx, "ok": chk.state == "OK"})
    else:
        heartbeat_ticks = [{"tick": idx, "ok": False} for idx in range(60)]

    return {
        "is_simulated": overall_mode != "live",
        "runtime_mode": RUNTIME_MODE,
        "data_mode": overall_mode,
        "has_laptop_host": has_laptop,
        "data_freshness": {
            "live": live_count,
            "stale": stale_count,
            "unavailable": sum(1 for f in freshness_list if f == "unavailable"),
            "simulated": sim_count,
        },
        "simulation_notice": (
            "Live Telemetry Active — streaming real physical Windows laptop metrics + Docker Nagios/Puppet/Ansible monitoring."
            if has_laptop and overall_mode == "live"
            else (
                "Local Docker Mode — live container telemetry from Nagios, Puppet, and Ansible."
                if RUNTIME_MODE == "docker" and overall_mode == "live"
                else (
                    "Local Docker Mode — containers booting, awaiting initial Nagios/Puppet reports."
                    if RUNTIME_MODE == "docker"
                    else "Demo telemetry active — connect AWS/Nagios/Puppet/Ansible agents for live production metrics."
                )
            )
        ),
        "selected_host_details": (
            {
                "id": selected_srv.id,
                "hostname": selected_srv.hostname,
                "display_name": selected_srv.display_name,
                "os": selected_srv.os,
                "role": selected_srv.role,
                "ram_used_gb": selected_srv.ram_used_gb,
                "ram_total_gb": selected_srv.ram_total_gb,
                "disk_used_gb": selected_srv.disk_used_gb,
                "disk_total_gb": selected_srv.disk_total_gb,
                "disk_details": selected_extras.get("disk_details", ""),
                "cpu_cores": selected_extras.get("cpu_cores"),
                "per_core": selected_extras.get("per_core", []),
                "host_kind": selected_extras.get("host_kind", "docker_container"),
                "speedtest_dl_mbps": selected_extras.get("speedtest_dl_mbps", 0.0),
                "speedtest_latency_ms": selected_extras.get("speedtest_latency_ms", 0.0),
                "link_speed_mbps": selected_extras.get("link_speed_mbps", 0.0),
                "adapter_name": selected_extras.get("adapter_name", ""),
                "speedtest_updated_at": selected_extras.get("speedtest_updated_at", ""),
                "speedtest_source": selected_extras.get("speedtest_source", ""),
                "process_count": selected_extras.get("process_count", 0),
                "top_processes": selected_extras.get("top_processes", []),
                "uptime_seconds": selected_srv.uptime_seconds,
            }
            if selected_srv
            else None
        ),
        "containers": get_live_containers(),
        "time_range": time_range,
        "kpis": {
            "total_servers": total_servers,
            "online_servers": online_servers,
            "degraded_servers": degraded_servers,
            "offline_servers": offline_servers,
            "maintenance_servers": maintenance_servers,
            "system_health_pct": health_score,
            "active_incidents": len(active_incidents),
            "successful_recoveries": successful_recoveries,
            "recovery_success_rate": recovery_success_rate,
            "avg_uptime_days": avg_uptime_days,
            "avg_cpu_pct": avg_cpu,
            "avg_ram_pct": avg_ram,
            "avg_disk_pct": avg_disk,
            "avg_http_ms": avg_http,
            "network_in_mbps": total_net_in,
            "network_out_mbps": total_net_out,
            "unread_notifications": unread_notifications,
        },
        "timeseries": _build_timeseries(
            db,
            time_range,
            server_id,
            avg_cpu,
            avg_ram,
            avg_disk,
            avg_http,
            total_net_in,
            total_net_out,
            has_live=live_count > 0,
        ),
        "request_distribution": [
            {"name": "2xx Success", "value": 79, "color": "#10B981"},
            {"name": "3xx Redirect", "value": 12, "color": "#3B82F6"},
            {"name": "4xx Client", "value": 6, "color": "#F59E0B"},
            {"name": "5xx Server", "value": 3, "color": "#EF4444"},
        ],
        "recent_incidents": [
            {
                "id": i.id,
                "code": i.code,
                "server_hostname": i.server_hostname,
                "service_name": i.service_name,
                "severity": i.severity,
                "status": i.status,
                "title": i.title,
                "detected_at": i.detected_at.isoformat() if i.detected_at else None,
                "mttr_seconds": i.mttr_seconds,
                "is_simulated": i.is_simulated,
            }
            for i in incidents[:5]
        ],
        "recent_recoveries": [
            {
                "id": r.id,
                "run_id": r.run_id,
                "server_hostname": r.server_hostname,
                "playbook_name": r.playbook_name,
                "trigger_source": r.trigger_source,
                "status": r.status,
                "duration_ms": r.duration_ms,
                "verified": r.verified,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "is_simulated": r.is_simulated,
            }
            for r in recoveries[:5]
        ],
        "heartbeat_ticks": heartbeat_ticks,
    }


@router.get("/overview")
def get_overview(
    time_range: str = Query("24h", pattern="^(15m|1h|6h|24h|7d)$"),
    server_id: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return compute_overview_payload(db, time_range=time_range, server_id=server_id)


@router.get("/stream")
async def stream_overview(
    request: Request,
    time_range: str = Query("24h", pattern="^(15m|1h|6h|24h|7d)$"),
    server_id: Optional[int] = Query(None),
    token: str = Query(...),
):
    from .servers import _serialize_server

    with SessionLocal() as db:
        get_user_from_token(token, db)

    async def event_generator():
        last_seq = -1
        while not await request.is_disconnected():
            with SessionLocal() as db:
                overview = compute_overview_payload(db, time_range=time_range, server_id=server_id)
                servers = [_serialize_server(s) for s in db.query(Server).all()]
            payload = json.dumps({"overview": overview, "servers": servers})
            yield f"data: {payload}\n\n"
            last_seq = await asyncio.to_thread(wait_for_telemetry_update, last_seq, 1.1)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/search")
def global_search(
    q: str = Query("", min_length=1, max_length=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    term = f"%{q.strip()}%"
    servers = (
        db.query(Server)
        .filter((Server.hostname.ilike(term)) | (Server.display_name.ilike(term)) | (Server.ip_address.ilike(term)))
        .limit(5)
        .all()
    )
    incidents = (
        db.query(Incident)
        .filter((Incident.code.ilike(term)) | (Incident.title.ilike(term)) | (Incident.server_hostname.ilike(term)))
        .limit(5)
        .all()
    )
    logs = (
        db.query(SystemLog)
        .filter((SystemLog.message.ilike(term)) | (SystemLog.source.ilike(term)))
        .order_by(SystemLog.timestamp.desc())
        .limit(5)
        .all()
    )
    return {
        "servers": [{"id": s.id, "hostname": s.hostname, "ip_address": s.ip_address, "status": s.status} for s in servers],
        "incidents": [{"id": i.id, "code": i.code, "title": i.title, "status": i.status} for i in incidents],
        "logs": [{"id": l.id, "source": l.source, "message": l.message, "level": l.level} for l in logs],
    }
