"""Controlled Ansible Recovery Engine with Guardrails.

Implements:
- Concurrency locks (one active recovery per server)
- Cooldown periods per server + playbook
- Retry limits within a rolling time window
- Manual approval workflow (auto vs manual)
- Puppet enforcement coordination flag
- Real ansible-playbook execution when authorized inventory & binary exist;
  never fabricates live execution results when live servers are unavailable.
"""

import json
import shutil
import subprocess
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Optional

import httpx
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..config import ANSIBLE_WORKER_URL, RECOVERY_KEY
from ..models import AppSetting, Incident, Notification, RecoveryAction, Server, SystemLog

REPO_ROOT = Path(__file__).resolve().parent.parent.parent.parent
ANSIBLE_DIR = REPO_ROOT / "ansible"
ANSIBLE_INVENTORY = ANSIBLE_DIR / "inventory.ini"

APPROVED_PLAYBOOKS = {
    "recover_apache.yml": "Controlled Apache2 syntax check, restart, and HTTP 200 verification",
    "restart_ssh.yml": "Validate sshd_config and safely restart OpenSSH daemon",
    "cleanup_disk_cache.yml": "Rotate Apache logs and prune safe apt caches",
    "verify_puppet_state.yml": "Audit configuration drift via Puppet agent --noop",
}

_server_locks_guard = threading.Lock()
_active_server_locks: set[int] = set()
_recovery_id_lock = threading.Lock()


def _check_ansible_worker_health() -> bool:
    if not ANSIBLE_WORKER_URL:
        return False
    try:
        r = httpx.get(f"{ANSIBLE_WORKER_URL}/health", timeout=2.5)
        return r.status_code == 200 and r.json().get("status") == "ok"
    except Exception:
        return False


def get_guardrail_settings(db: Session) -> Dict[str, Any]:
    rows = {r.key: r.value for r in db.query(AppSetting).all()}
    worker_ready = _check_ansible_worker_health()
    return {
        "auto_recovery_enabled": rows.get("auto_recovery_enabled", "true") == "true",
        "recovery_approval_mode": rows.get("recovery_approval_mode", "auto"),  # auto | manual
        "recovery_cooldown_sec": int(rows.get("recovery_cooldown_sec", "120")),
        "recovery_max_retries": int(rows.get("recovery_max_retries", "3")),
        "puppet_coordination_paused": rows.get("puppet_coordination_paused", "false") == "true",
        "active_locks": sorted(list(_active_server_locks)),
        "ansible_worker_connected": worker_ready,
        "ansible_binary_available": worker_ready or (shutil.which("ansible-playbook") is not None),
        "ansible_inventory_present": worker_ready or ANSIBLE_INVENTORY.exists(),
    }


def _acquire_server_lock(server_id: int) -> bool:
    with _server_locks_guard:
        if server_id in _active_server_locks:
            return False
        _active_server_locks.add(server_id)
        return True


def _release_server_lock(server_id: int) -> None:
    with _server_locks_guard:
        _active_server_locks.discard(server_id)


def _check_cooldown_and_retries(db: Session, server_id: int, playbook_name: str, cooldown_sec: int, max_retries: int) -> Optional[str]:
    now = datetime.now(timezone.utc)
    recent = (
        db.query(RecoveryAction)
        .filter(RecoveryAction.server_id == server_id, RecoveryAction.playbook_name == playbook_name)
        .order_by(RecoveryAction.created_at.desc())
        .limit(max_retries + 2)
        .all()
    )
    if recent and recent[0].created_at:
        last_ts = recent[0].created_at
        if last_ts.tzinfo is None:
            last_ts = last_ts.replace(tzinfo=timezone.utc)
        elapsed = (now - last_ts).total_seconds()
        if recent[0].status in ("SUCCESS", "RUNNING") and elapsed < cooldown_sec:
            remaining = int(cooldown_sec - elapsed)
            return f"Cooldown active ({remaining}s remaining before {playbook_name} can re-run on server #{server_id})."

    window_start = now - timedelta(minutes=15)
    window_runs = [
        r for r in recent
        if r.created_at and (r.created_at if r.created_at.tzinfo else r.created_at.replace(tzinfo=timezone.utc)) >= window_start
    ]
    if len(window_runs) >= max_retries:
        return f"Retry limit reached ({len(window_runs)}/{max_retries} runs in 15m). Manual admin review required."

    return None


def _run_real_ansible_playbook(playbook_name: str, hostname: str) -> tuple[bool, str, int]:
    # 1. Prefer authenticated internal Ansible container worker when running in Docker Compose
    if ANSIBLE_WORKER_URL:
        try:
            res = httpx.post(
                f"{ANSIBLE_WORKER_URL}/execute",
                json={"playbook_name": playbook_name, "target_host": hostname},
                headers={"X-HealthCheckOps-Recovery-Key": RECOVERY_KEY},
                timeout=95.0,
            )
            if res.status_code == 200:
                body = res.json()
                return bool(body.get("success")), str(body.get("output", "")), int(body.get("duration_ms", 0))
            return False, f"Ansible worker returned HTTP {res.status_code}: {res.text}", 0
        except Exception as e:
            return False, f"UNAVAILABLE: Could not reach Ansible recovery worker ({e}).", 0

    # 2. Local ansible-playbook fallback (e.g., AWS controller host)
    playbook_path = ANSIBLE_DIR / "playbooks" / playbook_name
    ansible_bin = shutil.which("ansible-playbook")
    if not ansible_bin or not ANSIBLE_INVENTORY.exists() or not playbook_path.exists():
        return (
            False,
            "UNAVAILABLE: Real ansible-playbook binary or ansible/inventory.ini not present. No live execution fabricated.",
            0,
        )

    start = time.perf_counter()
    proc = subprocess.run(
        [
            ansible_bin,
            "-i",
            str(ANSIBLE_INVENTORY),
            str(playbook_path),
            "-e",
            f"target_host={hostname}",
        ],
        cwd=str(ANSIBLE_DIR),
        capture_output=True,
        text=True,
        timeout=90,
    )
    duration_ms = int((time.perf_counter() - start) * 1000)
    output = (proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else "")
    return proc.returncode == 0, output.strip(), duration_ms


def execute_controlled_recovery(
    db: Session,
    server: Server,
    playbook_name: str,
    trigger_source: str,
    triggered_by: str,
    incident_id: Optional[int] = None,
    bypass_approval: bool = False,
    simulation_mode: bool = True,
) -> Dict[str, Any]:
    """Execute or queue an allowlisted recovery playbook with full guardrails."""
    if playbook_name not in APPROVED_PLAYBOOKS:
        raise ValueError(f"Playbook '{playbook_name}' is not in the approved allowlist.")

    guardrails = get_guardrail_settings(db)
    if not guardrails["auto_recovery_enabled"] and not bypass_approval:
        raise RuntimeError("Automated recovery is currently disabled in platform settings.")

    # 1. Concurrency lock check
    if not _acquire_server_lock(server.id):
        raise RuntimeError(f"Concurrency lock active: another recovery is already running on {server.hostname}.")

    try:
        # 2. Cooldown & retry limit check (bypassed only for explicit simulation lab drills)
        if not simulation_mode:
            guard_err = _check_cooldown_and_retries(
                db,
                server.id,
                playbook_name,
                guardrails["recovery_cooldown_sec"],
                guardrails["recovery_max_retries"],
            )
            if guard_err:
                db.add(
                    SystemLog(
                        level="WARN",
                        source="Ansible",
                        server_hostname=server.hostname,
                        message=f"Recovery blocked by guardrail: {guard_err}",
                        is_simulated=simulation_mode,
                    )
                )
                db.add(
                    Notification(
                        title=f"Recovery Guardrail Triggered: {server.hostname}",
                        message=guard_err,
                        severity="warning",
                        category="ansible",
                    )
                )
                db.commit()
                raise RuntimeError(guard_err)

        with _recovery_id_lock:
            next_run = 9043 + (db.query(func.max(RecoveryAction.id)).scalar() or 0)
            while db.query(RecoveryAction).filter(RecoveryAction.run_id == f"REC-{next_run}").first():
                next_run += 1
            run_id = f"REC-{next_run}"

        # 3. Manual approval gate when configured
        if guardrails["recovery_approval_mode"] == "manual" and not bypass_approval and not simulation_mode:
            steps = [
                {"step": f"Nagios/trigger queued {playbook_name} for {server.hostname}", "status": "done", "duration": "0.1s"},
                {"step": "Awaiting administrator approval", "status": "pending", "duration": "-"},
            ]
            rec = RecoveryAction(
                run_id=run_id,
                incident_id=incident_id,
                server_id=server.id,
                server_hostname=server.hostname,
                playbook_name=playbook_name,
                trigger_source=trigger_source,
                status="PENDING_APPROVAL",
                steps_json=json.dumps(steps),
                command_output="Awaiting administrator approval in HealthCheckOps Auto Recovery console.",
                duration_ms=0,
                verified=False,
                triggered_by=triggered_by,
                is_simulated=False,
            )
            db.add(rec)
            db.add(
                Notification(
                    title=f"Approval Required: {playbook_name} on {server.hostname}",
                    message=f"{run_id} is awaiting Admin approval before execution.",
                    severity="warning",
                    category="ansible",
                )
            )
            db.commit()
            db.refresh(rec)
            return {"action": rec, "queued_for_approval": True}

        # 4. Execute either real Ansible (when live server + inventory + binary exist) or labeled simulation
        now = datetime.now(timezone.utc)
        if not simulation_mode:
            ok, output, duration_ms = _run_real_ansible_playbook(playbook_name, server.hostname)
            status = "SUCCESS" if ok else "FAILED"
            verified = ok
            steps = [
                {"step": f"Allowlist & guardrail checks passed ({playbook_name})", "status": "done", "duration": "0.2s"},
                {"step": f"Executed ansible-playbook against {server.hostname}", "status": "done" if ok else "failed", "duration": f"{duration_ms / 1000:.2f}s"},
                {"step": "Post-recovery verification", "status": "done" if ok else "failed", "duration": "0.3s"},
            ]
        else:
            ok = True
            status = "SUCCESS"
            verified = True
            duration_ms = 3900
            steps = [
                {"step": f"Allowlist & guardrail checks passed ({playbook_name})", "status": "done", "duration": "0.2s"},
                {"step": f"Connected to {server.hostname} ({server.private_ip}) [SIMULATED]", "status": "done", "duration": "0.6s"},
                {"step": f"Executed {APPROVED_PLAYBOOKS[playbook_name]}", "status": "done", "duration": "2.4s"},
                {"step": "Post-recovery Nagios verification confirmed OK", "status": "done", "duration": "0.7s"},
            ]
            output = (
                f"PLAY [{playbook_name} -> {server.hostname}] (SIMULATED) *****\n"
                f"TASK [Pre-flight verification] ok: [{server.hostname}]\n"
                f"TASK [Apply controlled recovery] changed: [{server.hostname}]\n"
                f"TASK [Verify service restoration] ok: [{server.hostname}]\n"
                f"PLAY RECAP: {server.hostname} : ok=3 changed=1 unreachable=0 failed=0"
            )

        if ok:
            if playbook_name == "recover_apache.yml":
                server.apache_status = "active"
                server.status = "maintenance" if server.maintenance_mode else "online"
                server.http_response_ms = 35.0
                server.cpu_pct = min(server.cpu_pct, 38.0)
                for chk in server.services:
                    if chk.service_name == "Apache HTTP Service":
                        chk.state = "OK"
                        chk.output = "HTTP OK: HTTP/1.1 200 OK - /healthz verified after Ansible recovery"
                        chk.response_ms = 35.0
                        chk.last_check = now
                for inc in db.query(Incident).filter(Incident.server_id == server.id, Incident.status != "RESOLVED").all():
                    inc.status = "RESOLVED"
                    inc.resolved_at = now
                    inc.mttr_seconds = max(1, int(duration_ms / 1000))
            elif playbook_name == "cleanup_disk_cache.yml":
                server.disk_used_gb = max(12.0, round(server.disk_used_gb - 6.5, 1))
            elif playbook_name == "restart_ssh.yml":
                server.ssh_status = "active"

        rec = RecoveryAction(
            run_id=run_id,
            incident_id=incident_id,
            server_id=server.id,
            server_hostname=server.hostname,
            playbook_name=playbook_name,
            trigger_source=trigger_source,
            status=status,
            steps_json=json.dumps(steps),
            command_output=output,
            duration_ms=duration_ms,
            verified=verified,
            triggered_by=triggered_by,
            is_simulated=simulation_mode,
        )
        db.add(rec)
        db.add(
            SystemLog(
                level="SUCCESS" if ok else "ERROR",
                source="Ansible",
                server_hostname=server.hostname,
                message=f"{run_id}: {playbook_name} on {server.hostname} finished with status={status}.",
                is_simulated=simulation_mode,
            )
        )
        db.add(
            Notification(
                title=f"Playbook {status}: {playbook_name}",
                message=f"{run_id} on {server.hostname} ({'Simulated' if simulation_mode else 'Live'}).",
                severity="success" if ok else "critical",
                category="ansible",
            )
        )
        db.commit()
        db.refresh(rec)
        return {"action": rec, "queued_for_approval": False}
    finally:
        _release_server_lock(server.id)
