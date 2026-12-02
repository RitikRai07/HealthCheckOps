from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..auth import get_current_user, require_admin
from ..database import get_db
from ..models import Incident, Server, SystemLog, User
from ..schemas import IncidentCreateRequest, IncidentUpdateRequest

router = APIRouter(prefix="/api/incidents", tags=["Incidents"])


def _serialize_incident(inc: Incident):
    return {
        "id": inc.id,
        "code": inc.code,
        "server_id": inc.server_id,
        "server_hostname": inc.server_hostname,
        "service_name": inc.service_name,
        "severity": inc.severity,
        "status": inc.status,
        "response_mode": inc.response_mode,
        "title": inc.title,
        "description": inc.description,
        "detected_at": inc.detected_at.isoformat() if inc.detected_at else None,
        "resolved_at": inc.resolved_at.isoformat() if inc.resolved_at else None,
        "mttr_seconds": inc.mttr_seconds,
        "is_simulated": inc.is_simulated,
    }


@router.get("")
def list_incidents(
    status: str = Query("all"),
    severity: str = Query("all"),
    search: str = Query(""),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Incident)
    if status != "all":
        query = query.filter(Incident.status == status)
    if severity != "all":
        query = query.filter(Incident.severity == severity)
    if search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            (Incident.code.ilike(term))
            | (Incident.title.ilike(term))
            | (Incident.server_hostname.ilike(term))
            | (Incident.service_name.ilike(term))
        )
    incidents = query.order_by(Incident.detected_at.desc()).all()

    all_inc = db.query(Incident).all()
    summary = {
        "total": len(all_inc),
        "active": sum(1 for i in all_inc if i.status != "RESOLVED"),
        "resolved": sum(1 for i in all_inc if i.status == "RESOLVED"),
        "critical": sum(1 for i in all_inc if i.severity == "CRITICAL"),
        "avg_mttr_seconds": round(
            sum(i.mttr_seconds for i in all_inc if i.mttr_seconds is not None)
            / max(1, sum(1 for i in all_inc if i.mttr_seconds is not None)),
            1,
        ),
    }

    return {
        "is_simulated": True,
        "summary": summary,
        "incidents": [_serialize_incident(i) for i in incidents],
    }


@router.post("")
def create_incident(
    payload: IncidentCreateRequest,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    srv = db.query(Server).filter(Server.id == payload.server_id).first()
    if not srv:
        raise HTTPException(status_code=404, detail="Server not found")
    code = f"INC-{2402 + db.query(Incident).count()}"
    inc = Incident(
        code=code,
        server_id=srv.id,
        server_hostname=srv.hostname,
        service_name=payload.service_name,
        severity=payload.severity,
        status="TRIGGERED",
        response_mode="Manual Incident Creation",
        title=payload.title,
        description=payload.description,
        is_simulated=True,
    )
    db.add(inc)
    db.add(
        SystemLog(
            level="WARN",
            source="Nagios",
            server_hostname=srv.hostname,
            message=f"{code}: {payload.title}",
        )
    )
    db.commit()
    db.refresh(inc)
    return _serialize_incident(inc)


@router.patch("/{incident_id}")
def update_incident(
    incident_id: int,
    payload: IncidentUpdateRequest,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")
    inc.status = payload.status
    if payload.status == "RESOLVED":
        now = datetime.now(timezone.utc)
        inc.resolved_at = now
        if inc.detected_at:
            detected = inc.detected_at if inc.detected_at.tzinfo else inc.detected_at.replace(tzinfo=timezone.utc)
            inc.mttr_seconds = max(1, int((now - detected).total_seconds()))
        srv = db.query(Server).filter(Server.id == inc.server_id).first()
        if srv and not srv.maintenance_mode:
            srv.status = "online"
            srv.apache_status = "active"
            srv.http_response_ms = 39.0
            srv.cpu_pct = min(srv.cpu_pct, 42.0)
            for chk in srv.services:
                chk.state = "OK"
    db.add(
        SystemLog(
            level="INFO" if payload.status != "RESOLVED" else "SUCCESS",
            source="System",
            server_hostname=inc.server_hostname,
            message=f"{inc.code} transitioned to {payload.status} by {current_user.email}.",
        )
    )
    db.commit()
    db.refresh(inc)
    return _serialize_incident(inc)
