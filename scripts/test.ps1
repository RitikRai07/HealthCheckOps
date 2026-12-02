# HealthCheckOps — Containerized Integration & Smoke Test Suite
$ErrorActionPreference = "Stop"

Write-Host "[1/4] Checking Docker Compose container health..." -ForegroundColor Cyan
docker compose ps

Write-Host "`n[2/4] Verifying Ansible -> managed-node SSH connectivity..." -ForegroundColor Cyan
docker exec hcops-ansible ansible -i /etc/ansible/inventory/inventory.ini managed-node -m ping

Write-Host "`n[3/4] Checking Nagios configuration validity..." -ForegroundColor Cyan
docker exec hcops-nagios /usr/sbin/nagios4 -v /etc/nagios4/nagios.cfg | Select-String "Things look okay"

Write-Host "`n[4/4] Validating Terraform blueprint inside Terraform container..." -ForegroundColor Cyan
docker compose run --rm terraform fmt -check
docker compose run --rm terraform init -backend=false
docker compose run --rm terraform validate
