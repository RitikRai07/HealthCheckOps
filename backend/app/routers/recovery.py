import json
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..auth import get_current_user, require_admin
from ..database import get_db
from ..models import AppSetting, RecoveryAction, Server, SystemLog, User
from ..schemas import PlaybookRunRequest
from ..services.recovery_engine import (
    APPROVED_PLAYBOOKS,
    execute_controlled_recovery,
    get_guardrail_settings,
)

router = APIRouter(prefix="/api/recovery", tags=["Auto Recovery"])


class PuppetPauseRequest(BaseModel):
    paused: bool


def _serialize_recovery(rec: RecoveryAction):
    return {
        "id": rec.id,
        "run_id": rec.run_id,
        "incident_id": rec.incident_id,
        "server_id": rec.server_id,
        "server_hostname": rec.server_hostname,
        "playbook_name": rec.playbook_name,
        "trigger_source": rec.trigger_source,
        "status": rec.status,
        "steps": json.loads(rec.steps_json) if rec.steps_json else [],
        "command_output": rec.command_output,
        "duration_ms": rec.duration_ms,
        "verified": rec.verified,
        "triggered_by": rec.triggered_by,
        "created_at": rec.created_at.isoformat() if rec.created_at else None,
        "is_simulated": rec.is_simulated,
    }


@router.get("")
def list_recoveries(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    runs = db.query(RecoveryAction).order_by(RecoveryAction.created_at.desc()).all()
    total = len(runs)
    succeeded = sum(1 for r in runs if r.status == "SUCCESS")
    pending = sum(1 for r in runs if r.status == "PENDING_APPROVAL")
    avg_dur = round(sum(r.duration_ms for r in runs) / max(1, total) / 1000, 2)
    return {
        "is_simulated": all(r.is_simulated for r in runs) if runs else True,
        "summary": {
            "total_runs": total,
            "succeeded": succeeded,
            "failed": sum(1 for r in runs if r.status == "FAILED"),
            "pending_approval": pending,
            "success_rate": round((succeeded / max(1, total)) * 100, 1),
            "avg_duration_sec": avg_dur,
        },
        "guardrails": get_guardrail_settings(db),
        "approved_playbooks": APPROVED_PLAYBOOKS,
        "recoveries": [_serialize_recovery(r) for r in runs],
    }


@router.get("/guardrails")
def get_guardrails(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_guardrail_settings(db)


@router.post("/puppet-coordination")
def toggle_puppet_coordination(
    payload: PuppetPauseRequest,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = db.query(AppSetting).filter(AppSetting.key == "puppet_coordination_paused").first()
    val = "true" if payload.paused else "false"
    if row:
        row.value = val
    else:
        db.add(AppSetting(key="puppet_coordination_paused", value=val))
    db.add(
        SystemLog(
            level="INFO",
            source="Puppet",
            server_hostname="hc-ctrl-01",
            message=f"Puppet enforcement coordination {'PAUSED for controlled failure test' if payload.paused else 'RESUMED'} by {current_user.email}.",
            is_simulated=False,
        )
    )
    db.commit()
    return {"puppet_coordination_paused": payload.paused}


@router.post("/run")
def run_playbook(
    payload: PlaybookRunRequest,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if payload.playbook_name not in APPROVED_PLAYBOOKS:
        raise HTTPException(
            status_code=403,
            detail=f"Playbook '{payload.playbook_name}' is not in the approved recovery allowlist.",
        )
    srv = db.query(Server).filter(Server.id == payload.server_id).first()
    if not srv:
        raise HTTPException(status_code=404, detail="Target server not found")

    try:
        res = execute_controlled_recovery(
            db=db,
            server=srv,
            playbook_name=payload.playbook_name,
            trigger_source=payload.trigger_source,
            triggered_by=current_user.email,
            bypass_approval=True,
            simulation_mode=srv.is_simulated,
        )
    except RuntimeError as e:
        raise HTTPException(status_code=409, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=403, detail=str(e))

    return _serialize_recovery(res["action"])


@router.post("/{recovery_id}/approve")
def approve_recovery(
    recovery_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    pending = db.query(RecoveryAction).filter(RecoveryAction.id == recovery_id).first()
    if not pending:
        raise HTTPException(status_code=404, detail="Recovery action not found")
    if pending.status != "PENDING_APPROVAL":
        raise HTTPException(status_code=400, detail="Recovery action is not pending approval")

    srv = db.query(Server).filter(Server.id == pending.server_id).first()
    if not srv:
        raise HTTPException(status_code=404, detail="Target server not found")

    pending.status = "REJECTED"
    pending.command_output = f"Approved by {current_user.email}; superseding with controlled execution."
    db.commit()

    try:
        res = execute_controlled_recovery(
            db=db,
            server=srv,
            playbook_name=pending.playbook_name,
            trigger_source=f"Admin Approved ({pending.run_id})",
            triggered_by=current_user.email,
            incident_id=pending.incident_id,
            bypass_approval=True,
            simulation_mode=srv.is_simulated,
        )
    except RuntimeError as e:
        raise HTTPException(status_code=409, detail=str(e))

    return _serialize_recovery(res["action"])


@router.post("/{recovery_id}/reject")
def reject_recovery(
    recovery_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    pending = db.query(RecoveryAction).filter(RecoveryAction.id == recovery_id).first()
    if not pending:
        raise HTTPException(status_code=404, detail="Recovery action not found")
    if pending.status != "PENDING_APPROVAL":
        raise HTTPException(status_code=400, detail="Recovery action is not pending approval")
    pending.status = "FAILED"
    pending.command_output = f"Rejected by administrator {current_user.email}."
    db.add(
        SystemLog(
            level="WARN",
            source="Ansible",
            server_hostname=pending.server_hostname,
            message=f"{pending.run_id} rejected by {current_user.email}.",
            is_simulated=pending.is_simulated,
        )
    )
    db.commit()
    db.refresh(pending)
    return _serialize_recovery(pending)
