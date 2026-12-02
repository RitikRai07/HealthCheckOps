#!/usr/bin/env python3
"""Restricted Nagios Event Handler & Telemetry Reporter: hcops_event_handler.py

Invoked by Nagios Core on service state changes.
- Posts live Nagios check telemetry to FastAPI (/api/integrations/nagios/ingest).
- Enforces the architectural boundary: Nagios only notifies the backend; the
  backend enforces cooldowns, retry limits, concurrency locks, and manual approval
  before executing allowlisted Ansible recovery playbooks.
"""

import argparse
import json
import os
import sys
import urllib.request


def main():
    parser = argparse.ArgumentParser(description="HealthCheckOps Restricted Nagios Event Handler")
    parser.add_argument("--host", required=True)
    parser.add_argument("--service", required=True)
    parser.add_argument("--state", required=True, choices=["OK", "WARNING", "CRITICAL", "UNKNOWN"])
    parser.add_argument("--state-type", required=True, choices=["SOFT", "HARD"])
    parser.add_argument("--attempt", type=int, default=1)
    parser.add_argument("--output", default="")
    parser.add_argument("--perfdata", default="")
    args = parser.parse_args()

    endpoint = os.getenv("HEALTHCHECKOPS_NAGIOS_INGEST_URL", "http://127.0.0.1:8000/api/integrations/nagios/ingest")
    agent_key = os.getenv("HEALTHCHECKOPS_AGENT_KEY", "hcops-agent-shared-key")

    payload = {
        "hostname": args.host,
        "service_name": args.service,
        "state": args.state,
        "state_type": args.state_type,
        "attempt": args.attempt,
        "output": args.output,
        "perfdata": args.perfdata,
        "trigger_recovery": args.state == "CRITICAL" and args.state_type == "HARD",
    }

    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "X-HealthCheckOps-Agent-Key": agent_key,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            print(resp.read().decode("utf-8"))
    except Exception as e:
        print(f"Failed to notify HealthCheckOps backend: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
