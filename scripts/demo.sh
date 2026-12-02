#!/usr/bin/env bash
# HealthCheckOps — Live Docker Nagios -> Ansible Failure & Auto-Recovery Demo
set -euo pipefail

echo "[1/5] Verifying initial Apache health on managed-node (http://127.0.0.1:8081/healthz)..."
curl -fsS http://127.0.0.1:8081/healthz
echo ""

echo "[2/5] Pausing Puppet Apache enforcement & stopping Apache2 via Ansible..."
docker exec hcops-ansible ansible-playbook -i /etc/ansible/inventory/inventory.ini /etc/ansible/playbooks/prepare_controlled_failure_test.yml -e "target_host=managed-node"

echo "[3/5] Confirming Apache2 is down (HTTP probe expected to fail)..."
if curl -fsS --max-time 3 http://127.0.0.1:8081/healthz >/dev/null 2>&1; then
  echo "ERROR: Apache is still responding!"
  exit 1
else
  echo "Confirmed: managed-node Apache2 is DOWN."
fi

echo "[4/5] Waiting for Nagios Core to detect HARD CRITICAL & trigger Ansible auto-recovery (up to 75s)..."
RECOVERED=0
for i in $(seq 1 25); do
  if curl -fsS --max-time 2 http://127.0.0.1:8081/healthz >/dev/null 2>&1; then
    RECOVERED=1
    echo "SUCCESS: Apache2 automatically recovered and returned HTTP 200 OK after $((i * 3))s!"
    break
  fi
  printf "."
  sleep 3
done
echo ""

if [ "$RECOVERED" -ne 1 ]; then
  echo "Timed out waiting for automatic recovery. Inspect logs: docker compose logs nagios backend ansible"
  exit 1
fi

echo "[5/5] Fetching latest recovery run from FastAPI backend..."
curl -fsS http://127.0.0.1:8000/api/health
echo ""
echo "Demo complete! Open http://localhost:5173/dashboard/recovery and http://localhost:8082 to view live logs."
