"""Authenticated Internal Ansible Recovery Worker (port 8090).

Runs inside the isolated Ansible container. Never mounts Docker socket.
Executes only allowlisted playbooks against managed Docker/VM nodes over SSH.
"""

import os
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel

RECOVERY_KEY = os.getenv("HEALTHCHECKOPS_RECOVERY_KEY", "hcops-ansible-worker-secret-2026")
INVENTORY_PATH = Path("/etc/ansible/inventory/inventory.ini")
PLAYBOOKS_DIR = Path("/etc/ansible/playbooks")
LOG_FILE = Path("/var/log/healthcheckops-ansible/executions.log")

ALLOWED_PLAYBOOKS = {
    "recover_apache.yml",
    "restart_ssh.yml",
    "cleanup_disk_cache.yml",
    "verify_puppet_state.yml",
    "prepare_controlled_failure_test.yml",
}

app = FastAPI(title="HealthCheckOps Ansible Recovery Worker", version="1.0.0")


class ExecuteRequest(BaseModel):
    playbook_name: str
    target_host: str = "managed-node"


@app.get("/health")
def health():
    return {
        "status": "ok",
        "inventory_exists": INVENTORY_PATH.exists(),
        "ssh_key_ready": Path("/etc/healthcheckops/ssh/id_ed25519").exists(),
    }


@app.post("/execute")
def execute_playbook(
    payload: ExecuteRequest,
    x_healthcheckops_recovery_key: Optional[str] = Header(default=None),
):
    if x_healthcheckops_recovery_key != RECOVERY_KEY:
        raise HTTPException(status_code=403, detail="Invalid recovery worker key")

    if payload.playbook_name not in ALLOWED_PLAYBOOKS:
        raise HTTPException(status_code=403, detail=f"Playbook '{payload.playbook_name}' is not allowlisted")

    playbook_path = PLAYBOOKS_DIR / payload.playbook_name
    if not playbook_path.exists() or not INVENTORY_PATH.exists():
        raise HTTPException(status_code=500, detail="Ansible inventory or playbook missing in container")

    start = time.perf_counter()
    proc = subprocess.run(
        [
            "ansible-playbook",
            "-i",
            str(INVENTORY_PATH),
            str(playbook_path),
            "-e",
            f"target_host={payload.target_host}",
        ],
        cwd="/etc/ansible",
        capture_output=True,
        text=True,
        timeout=90,
    )
    duration_ms = int((time.perf_counter() - start) * 1000)
    combined = ((proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else "")).strip()

    LOG_FILE.parent.mkdir(parents=True, exist_ok=True)
    with LOG_FILE.open("a", encoding="utf-8") as f:
        f.write(
            f"\n=== [{datetime.now(timezone.utc).isoformat()}] playbook={payload.playbook_name} "
            f"target={payload.target_host} rc={proc.returncode} duration_ms={duration_ms} ===\n{combined}\n"
        )

    return {
        "success": proc.returncode == 0,
        "returncode": proc.returncode,
        "duration_ms": duration_ms,
        "output": combined,
    }
