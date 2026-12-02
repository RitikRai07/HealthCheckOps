#!/usr/bin/env python3
"""Periodic Nagios status.dat -> FastAPI backend synchronizer.

Reads real Nagios Core service checks from /var/lib/nagios4/status.dat and
posts live metrics/states to FastAPI so the dashboard always reflects fresh
container-level Nagios telemetry (marked clearly as Docker container telemetry).
"""

import json
import os
import time
import urllib.request
from pathlib import Path

STATUS_DAT = Path("/var/lib/nagios4/status.dat")
INGEST_URL = os.getenv("HEALTHCHECKOPS_NAGIOS_INGEST_URL", "http://backend:8000/api/integrations/nagios/ingest")
AGENT_KEY = os.getenv("HEALTHCHECKOPS_AGENT_KEY", "hcops-agent-shared-key")
INTERVAL = int(os.getenv("NAGIOS_POLL_INTERVAL_SEC", "25"))

STATE_MAP = {"0": "OK", "1": "WARNING", "2": "CRITICAL", "3": "UNKNOWN"}


def parse_status_dat():
    if not STATUS_DAT.exists():
        return []
    services = []
    current = None
    in_service = False
    for raw in STATUS_DAT.read_text(encoding="utf-8", errors="replace").splitlines():
        line = raw.strip()
        if line == "servicestatus {":
            in_service = True
            current = {}
        elif line == "}" and in_service:
            if current and current.get("host_name") == "managed-node":
                services.append(current)
            in_service = False
            current = None
        elif in_service and "=" in line and current is not None:
            k, v = line.split("=", 1)
            current[k.strip()] = v.strip()
    return services


def post_ingest(svc: dict):
    state_code = svc.get("current_state", "3")
    state_str = STATE_MAP.get(state_code, "UNKNOWN")
    state_type = "HARD" if svc.get("state_type", "1") == "1" else "SOFT"
    attempt = int(svc.get("current_attempt", "1"))
    payload = {
        "hostname": svc.get("host_name", "managed-node"),
        "service_name": svc.get("service_description", "Unknown"),
        "state": state_str,
        "state_type": state_type,
        "attempt": attempt,
        "output": svc.get("plugin_output", ""),
        "perfdata": svc.get("performance_data", ""),
        "trigger_recovery": False,  # Event handler triggers immediate recovery; sync loop keeps metrics fresh
        "environment_type": "docker_container",
    }
    req = urllib.request.Request(
        INGEST_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "X-HealthCheckOps-Agent-Key": AGENT_KEY},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=5):
            pass
    except Exception as e:
        print(f"[nagios-sync] ingest error for {payload['service_name']}: {e}", flush=True)


def main():
    print(f"[nagios-sync] Starting status.dat sync loop every {INTERVAL}s -> {INGEST_URL}", flush=True)
    while True:
        for svc in parse_status_dat():
            if svc.get("has_been_checked", "0") == "1":
                post_ingest(svc)
        time.sleep(INTERVAL)


if __name__ == "__main__":
    main()
