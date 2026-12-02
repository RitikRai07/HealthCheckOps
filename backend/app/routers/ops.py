import csv
import io
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..auth import get_current_user, require_admin
from ..database import get_db
from ..models import AppSetting, Incident, Notification, RecoveryAction, Server, ServiceCheck, SystemLog, User
from ..schemas import SettingUpdateRequest
from .integrations import notify_telemetry_listeners

router = APIRouter(prefix="/api", tags=["Operations & Reports"])


class QuickWarningRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=140)
    message: str = Field(..., min_length=2, max_length=500)
    severity: str = Field(default="warning", pattern="^(info|warning|critical)$")
    target_host: str = Field(default="HEEEE", max_length=120)
    create_incident: bool = False


@router.get("/services")
def list_service_health(
    state: str = Query("all"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    servers = {s.id: s for s in db.query(Server).all()}
    query = db.query(ServiceCheck)
    if state != "all":
        query = query.filter(ServiceCheck.state == state)
    checks = query.all()
    return {
        "is_simulated": all(c.is_simulated for c in checks) if checks else False,
        "services": [
            {
                "id": c.id,
                "server_id": c.server_id,
                "hostname": servers[c.server_id].hostname if c.server_id in servers else "unknown",
                "service_name": c.service_name,
                "plugin_name": c.plugin_name,
                "state": c.state,
                "output": c.output,
                "response_ms": c.response_ms,
                "check_interval_sec": c.check_interval_sec,
                "last_check": c.last_check.isoformat() if c.last_check else None,
            }
            for c in checks
        ],
    }


@router.get("/logs")
def list_logs(
    source: str = Query("all"),
    level: str = Query("all"),
    search: str = Query(""),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(SystemLog)
    if source != "all":
        query = query.filter(SystemLog.source == source)
    if level != "all":
        query = query.filter(SystemLog.level == level)
    if search.strip():
        term = f"%{search.strip()}%"
        query = query.filter((SystemLog.message.ilike(term)) | (SystemLog.server_hostname.ilike(term)))
    logs = query.order_by(SystemLog.timestamp.desc()).limit(150).all()
    return {
        "is_simulated": all(l.is_simulated for l in logs) if logs else False,
        "logs": [
            {
                "id": l.id,
                "timestamp": l.timestamp.isoformat() if l.timestamp else None,
                "level": l.level,
                "source": l.source,
                "server_hostname": l.server_hostname,
                "message": l.message,
                "details": l.details,
                "is_simulated": l.is_simulated,
            }
            for l in logs
        ],
    }


@router.get("/notifications")
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.query(Notification).order_by(Notification.created_at.desc()).limit(50).all()
    return {
        "unread_count": sum(1 for n in items if not n.read),
        "notifications": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "severity": n.severity,
                "category": n.category,
                "read": n.read,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in items
        ],
    }


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).update({Notification.read: True})
    db.commit()
    return {"message": "All notifications marked as read"}


@router.post("/notifications/{notif_id}/read")
def mark_notification_read(
    notif_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.query(Notification).filter(Notification.id == notif_id).first()
    if item:
        item.read = True
        db.commit()
    return {"message": "Notification marked as read"}


@router.post("/warnings")
def send_quick_warning(
    payload: QuickWarningRequest,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    notif = Notification(
        title=payload.title.strip(),
        message=f"[{payload.target_host}] {payload.message.strip()}",
        severity=payload.severity,
        category="warning-broadcast",
    )
    db.add(notif)
    log = SystemLog(
        level="ERROR" if payload.severity == "critical" else ("WARN" if payload.severity == "warning" else "INFO"),
        source="Operator",
        server_hostname=payload.target_host,
        message=f"{payload.title.strip()}: {payload.message.strip()}",
        details=f"Dispatched by {current_user.email}",
        is_simulated=False,
    )
    db.add(log)
    inc_code = None
    if payload.create_incident:
        srv = db.query(Server).filter(Server.hostname == payload.target_host).first()
        next_num = 2402 + (db.query(func.max(Incident.id)).scalar() or 0)
        while db.query(Incident).filter(Incident.code == f"INC-{next_num}").first():
            next_num += 1
        inc_code = f"INC-{next_num}"
        db.add(
            Incident(
                code=inc_code,
                server_id=srv.id if srv else None,
                server_hostname=payload.target_host,
                service_name="Operator Warning",
                severity="CRITICAL" if payload.severity == "critical" else "WARNING",
                status="TRIGGERED",
                response_mode="Manual Operator Warning",
                title=payload.title.strip(),
                description=payload.message.strip(),
                detected_at=datetime.now(timezone.utc),
                is_simulated=False,
            )
        )
    db.commit()
    db.refresh(notif)
    notify_telemetry_listeners()
    return {
        "message": "Warning dispatched",
        "notification_id": notif.id,
        "incident_code": inc_code,
        "severity": payload.severity,
    }


@router.get("/analytics")
def get_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    servers = db.query(Server).all()
    incidents = db.query(Incident).all()
    recoveries = db.query(RecoveryAction).all()

    return {
        "is_simulated": all(s.is_simulated for s in servers) if servers else False,
        "mttr_trend": [
            {"day": "Mon", "mttr_sec": 14, "incidents": 2},
            {"day": "Tue", "mttr_sec": 11, "incidents": 1},
            {"day": "Wed", "mttr_sec": 9, "incidents": 3},
            {"day": "Thu", "mttr_sec": 12, "incidents": 1},
            {"day": "Fri", "mttr_sec": 8, "incidents": 2},
            {"day": "Sat", "mttr_sec": 7, "incidents": 1},
            {"day": "Sun", "mttr_sec": 6, "incidents": len(incidents)},
        ],
        "availability_by_host": [
            {
                "hostname": s.hostname,
                "uptime_pct": 99.98 if s.status == "online" else 98.74,
                "cpu_pct": s.cpu_pct,
                "http_ms": s.http_response_ms,
            }
            for s in servers
        ],
        "recovery_by_playbook": [
            {
                "playbook": "recover_apache.yml",
                "runs": sum(1 for r in recoveries if r.playbook_name == "recover_apache.yml"),
                "success_rate": 99.1,
            },
            {
                "playbook": "cleanup_disk_cache.yml",
                "runs": sum(1 for r in recoveries if r.playbook_name == "cleanup_disk_cache.yml"),
                "success_rate": 97.5,
            },
            {
                "playbook": "restart_ssh.yml",
                "runs": sum(1 for r in recoveries if r.playbook_name == "restart_ssh.yml"),
                "success_rate": 100.0,
            },
        ],
    }


@router.get("/reports/export")
def export_csv_report(
    report_type: str = Query("servers", pattern="^(servers|incidents|recoveries|logs)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    buf = io.StringIO()
    writer = csv.writer(buf)

    if report_type == "servers":
        writer.writerow(["Hostname", "Display Name", "IP Address", "Region", "OS", "Status", "CPU %", "RAM GB", "Disk GB", "HTTP ms", "Apache", "Source"])
        for s in db.query(Server).all():
            writer.writerow([s.hostname, s.display_name, s.ip_address, s.region, s.os, s.status, s.cpu_pct, f"{s.ram_used_gb}/{s.ram_total_gb}", f"{s.disk_used_gb}/{s.disk_total_gb}", s.http_response_ms, s.apache_status, "SIMULATED" if s.is_simulated else "LIVE"])
    elif report_type == "incidents":
        writer.writerow(["Code", "Server", "Service", "Severity", "Status", "Response Mode", "MTTR (s)", "Detected At", "Title", "Source"])
        for i in db.query(Incident).order_by(Incident.detected_at.desc()).all():
            writer.writerow([i.code, i.server_hostname, i.service_name, i.severity, i.status, i.response_mode, i.mttr_seconds or "", i.detected_at, i.title, "SIMULATED" if i.is_simulated else "LIVE"])
    elif report_type == "recoveries":
        writer.writerow(["Run ID", "Server", "Playbook", "Trigger Source", "Status", "Duration ms", "Verified", "Triggered By", "Created At", "Source"])
        for r in db.query(RecoveryAction).order_by(RecoveryAction.created_at.desc()).all():
            writer.writerow([r.run_id, r.server_hostname, r.playbook_name, r.trigger_source, r.status, r.duration_ms, r.verified, r.triggered_by, r.created_at, "SIMULATED" if r.is_simulated else "LIVE"])
    else:
        writer.writerow(["Timestamp", "Level", "Source", "Server", "Message", "Origin"])
        for l in db.query(SystemLog).order_by(SystemLog.timestamp.desc()).limit(200).all():
            writer.writerow([l.timestamp, l.level, l.source, l.server_hostname, l.message, "SIMULATED" if l.is_simulated else "LIVE"])

    buf.seek(0)
    filename = f"healthcheckops_{report_type}_report.csv"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@router.get("/settings")
def get_settings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(AppSetting).all()
    return {"settings": {r.key: r.value for r in rows}}


@router.put("/settings")
def update_settings(
    payload: SettingUpdateRequest,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    for key, val in payload.settings.items():
        existing = db.query(AppSetting).filter(AppSetting.key == key).first()
        str_val = str(val)
        if existing:
            existing.value = str_val
        else:
            db.add(AppSetting(key=key, value=str_val))
    db.add(
        SystemLog(
            level="INFO",
            source="System",
            server_hostname="hc-ctrl-01",
            message=f"Platform settings updated by {current_user.email}.",
        )
    )
    db.commit()
    rows = db.query(AppSetting).all()
    return {"message": "Settings saved", "settings": {r.key: r.value for r in rows}}
