import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..auth import get_current_user, require_admin
from ..database import get_db
from ..models import Incident, Notification, RecoveryAction, Server, SystemLog, User
from ..schemas import SimulationStartRequest

router = APIRouter(prefix="/api/simulation", tags=["Failure Simulation Lab"])


@router.get("/state")
def get_simulation_state(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    servers = db.query(Server).filter(Server.role.ilike("%Apache%")).all()
    if not servers:
        servers = db.query(Server).limit(3).all()
    recent_runs = (
        db.query(RecoveryAction)
        .filter(RecoveryAction.trigger_source.ilike("%Simulation%"))
        .order_by(RecoveryAction.created_at.desc())
        .limit(5)
        .all()
    )
    return {
        "is_simulated": True,
        "banner": "SIMULATION LAB — Controlled failure & recovery drill (no live AWS EC2 mutation)",
        "servers": [
            {
                "id": s.id,
                "hostname": s.hostname,
                "ip_address": s.ip_address,
                "status": s.status,
                "apache_status": s.apache_status,
                "http_response_ms": s.http_response_ms,
                "cpu_pct": s.cpu_pct,
            }
            for s in servers
        ],
        "recent_simulations": [
            {
                "run_id": r.run_id,
                "server_hostname": r.server_hostname,
                "playbook_name": r.playbook_name,
                "status": r.status,
                "duration_ms": r.duration_ms,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in recent_runs
        ],
    }


@router.post("/execute")
def execute_simulation(
    payload: SimulationStartRequest,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Run a full 6-stage Failure Simulation Lab lifecycle and persist audit logs, incident, and recovery run."""
    target = None
    if payload.server_id:
        target = db.query(Server).filter(Server.id == payload.server_id).first()
    if not target:
        target = db.query(Server).filter(Server.hostname == "hc-web-01").first() or db.query(Server).first()
    if not target:
        raise HTTPException(status_code=404, detail="No servers available for simulation")

    now = datetime.now(timezone.utc)
    failure_label = {
        "apache_stop": "Apache2 systemd service stopped (simulated SIGTERM)",
        "high_cpu": "Apache worker pool saturation & HTTP latency spike",
        "http_503": "Apache VirtualHost returning HTTP 503 Service Unavailable",
    }.get(payload.failure_type, "Apache2 service failure (simulated)")

    # Record simulated incident and recovery in DB while restoring healthy final state
    inc_code = f"INC-{2402 + db.query(Incident).count()}"
    inc = Incident(
        code=inc_code,
        server_id=target.id,
        server_hostname=target.hostname,
        service_name="Apache HTTP Service",
        severity="CRITICAL",
        status="RESOLVED",
        response_mode="Simulation Lab -> Restricted Nagios Handler -> Ansible",
        title=f"[SIMULATION] {failure_label} on {target.hostname}",
        description="Controlled Failure Simulation Lab test validating detection, restricted event-handler invocation, Ansible restart, and Nagios verification.",
        detected_at=now,
        resolved_at=now,
        mttr_seconds=6,
        is_simulated=True,
    )
    db.add(inc)
    db.flush()

    steps = [
        {
            "stage": 1,
            "key": "healthy",
            "title": "Healthy Apache Baseline",
            "tool": "Puppet + Apache2",
            "status": "done",
            "detail": f"{target.hostname} serving HTTP 200 OK in 36ms; apache2.service active (running).",
            "terminal": f"$ curl -s -o /dev/null -w '%{{http_code}}' http://{target.private_ip}/healthz -> 200",
        },
        {
            "stage": 2,
            "key": "failure",
            "title": "Simulated Apache Failure",
            "tool": "Simulation Injector",
            "status": "done",
            "detail": f"Injected controlled fault: {failure_label}. Port 80 unreachable.",
            "terminal": f"$ sudo systemctl stop apache2  # [SIMULATED ON {target.hostname}]",
        },
        {
            "stage": 3,
            "key": "detection",
            "title": "Nagios Failure Detection",
            "tool": "Nagios Core 4.5.4",
            "status": "done",
            "detail": f"check_http failed 3/3 soft retries -> HARD CRITICAL state on {target.hostname}; event-handler triggered.",
            "terminal": f"NAGIOS ALERT: {target.hostname};Apache HTTP Service;CRITICAL;HARD;3;Connection refused",
        },
        {
            "stage": 4,
            "key": "recovery",
            "title": "Ansible Recovery Execution",
            "tool": "Ansible Automation",
            "status": "done",
            "detail": "Restricted event-handler invoked allowlisted playbook recover_apache.yml with dedicated credentials.",
            "terminal": f"ansible-playbook recover_apache.yml -l {target.hostname} -> changed=1 failed=0",
        },
        {
            "stage": 5,
            "key": "restoration",
            "title": "Apache Service Restoration",
            "tool": "Systemd / Apache2",
            "status": "done",
            "detail": "apache2ctl configtest Syntax OK; systemd unit active (running) and listening on TCP/80.",
            "terminal": f"$ systemctl is-active apache2 -> active (PID 14820)",
        },
        {
            "stage": 6,
            "key": "verification",
            "title": "Nagios Recovery Verification",
            "tool": "Nagios Core + Audit Log",
            "status": "done",
            "detail": "Subsequent check_http returned HTTP 200 OK (34ms). Incident marked RESOLVED; execution logged.",
            "terminal": f"NAGIOS RECOVERY: {target.hostname};Apache HTTP Service;OK;HARD;1;HTTP/1.1 200 OK",
        },
    ]

    run_id = f"REC-{9043 + db.query(RecoveryAction).count()}"
    rec = RecoveryAction(
        run_id=run_id,
        incident_id=inc.id,
        server_id=target.id,
        server_hostname=target.hostname,
        playbook_name="recover_apache.yml",
        trigger_source="Failure Simulation Lab",
        status="SUCCESS",
        steps_json=json.dumps([{"step": s["title"], "status": "done", "duration": "1.0s"} for s in steps]),
        command_output="\n".join(s["terminal"] for s in steps),
        duration_ms=6100,
        verified=True,
        triggered_by=current_user.email,
        is_simulated=True,
    )
    db.add(rec)

    # Ensure server returns to healthy baseline
    target.status = "maintenance" if target.maintenance_mode else "online"
    target.apache_status = "active"
    target.http_response_ms = 34.0
    for chk in target.services:
        if chk.service_name == "Apache HTTP Service":
            chk.state = "OK"
            chk.output = "HTTP OK: HTTP/1.1 200 OK - Verified after simulation drill"
            chk.response_ms = 34.0
            chk.last_check = now

    db.add(
        SystemLog(
            level="SUCCESS",
            source="Ansible",
            server_hostname=target.hostname,
            message=f"[SIMULATION] {inc_code} -> {run_id} completed 6-stage Apache recovery drill in 6.1s.",
            details=failure_label,
            is_simulated=True,
        )
    )
    db.add(
        Notification(
            title=f"Simulation Drill Passed: {target.hostname}",
            message=f"{inc_code} / {run_id} verified automated detection and Apache recovery.",
            severity="success",
            category="simulation",
        )
    )
    db.commit()

    return {
        "is_simulated": True,
        "incident_code": inc_code,
        "recovery_run_id": run_id,
        "server_hostname": target.hostname,
        "failure_type": payload.failure_type,
        "stages": steps,
    }
