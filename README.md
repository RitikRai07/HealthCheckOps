# HealthCheckOps — Containerized Automated Server Health & Failure Recovery

HealthCheckOps is a containerized DevOps observability and automated self-healing platform integrating **Terraform**, **Puppet Server & Agent**, **Nagios Core**, **Ansible**, **FastAPI**, and **React + TypeScript** over a private Docker network (`healthcheckops-network`).

> **Zero Local Host Pollution:** All DevOps tools (Nagios Core, Ansible, Puppet Server, Puppet Agent, Apache2, Terraform CLI, Python FastAPI, React/Nginx) run inside isolated Docker containers — nothing is installed globally on Windows or WSL.

---

## Quick Start (One Command)

```powershell
# Verify Docker & Docker Compose
docker --version
docker compose version

# Start the complete platform
docker compose up -d --build

# Check container health
docker compose ps

# Follow live logs
docker compose logs -f
```

Or use the helper scripts in `scripts/`:
- Start stack: `.\scripts\start.ps1`
- Check health & HTTP probes: `.\scripts\health.ps1`
- Run smoke & integration tests: `.\scripts\test.ps1`
- Stream logs: `.\scripts\logs.ps1`
- Backup persistent volumes: `.\scripts\backup.ps1`
- Stop containers (keeps data): `.\scripts\stop.ps1`
- Run live Nagios → Ansible recovery demo (WSL/Bash): `bash scripts/demo.sh`

---

## Local URLs & Ports

| Application | Local URL | Notes |
| :--- | :--- | :--- |
| **HealthCheckOps Website** | `http://localhost:5173` | Production React UI served by Nginx with `/api` proxy |
| **FastAPI Backend** | `http://localhost:8000` | REST API + `/api/health` |
| **API Documentation** | `http://localhost:8000/docs` | Swagger UI |
| **Nagios Core Dashboard** | `http://localhost:8082` | Real Nagios Core 4 UI monitoring `managed-node` (8080 was already in use on host) |
| **Apache Test Website** | `http://localhost:8081` | Managed Ubuntu Apache2 app + `/healthz` |

Private internal ports (not exposed to host):
- `puppet-server:8140`
- `ansible:8090` (authenticated internal recovery worker)
- `managed-node:22` (SSH) & `5666` (Nagios NRPE)

---

## Demo Login Accounts
- **Admin:** `admin@healthcheckops.io` / `Admin@123`
- **Viewer:** `viewer@healthcheckops.io` / `Viewer@123`

---

## Container Architecture & Security
- **Private Network:** All service-to-service communication uses Docker DNS names (`backend`, `frontend`, `nagios`, `ansible`, `puppet-server`, `managed-node`) inside `healthcheckops-network`.
- **No Docker Socket Mounts:** Neither `ansible` nor `backend` mounts `/var/run/docker.sock`.
- **Dynamic SSH Key Provisioning:** `ansible` generates an `ed25519` keypair into the shared `ssh_keys` volume at startup (no hardcoded private keys).
- **Restricted Recovery Boundary:** Nagios Core executes `hcops_event_handler.py` → FastAPI backend enforces cooldowns, retry limits, concurrency locks, and manual/auto approval → authenticated call to `http://ansible:8090/execute` → `ansible-playbook` over SSH to `hc-ansible@managed-node`.
- **Persistent Volumes:** `sqlite_data`, `nagios_config`, `nagios_logs`, `puppet_ssl`, `puppet_code`, `managed_puppet_ssl`, `recovery_logs`, `ssh_keys`, `terraform_state`.

---

## On-Demand Terraform Container (No AWS Resources Created Automatically)

```powershell
# Format, initialize (no backend), and validate AWS blueprint inside Docker
docker compose run --rm terraform fmt -check
docker compose run --rm terraform init -backend=false
docker compose run --rm terraform validate

# Optional: plan only after configuring AWS credentials in .env
docker compose run --rm terraform plan
```

---

## Lifecycle Commands

| Command | Action |
| :--- | :--- |
| `docker compose up -d --build` | Build images and start all services |
| `docker compose ps` | Inspect container status & healthchecks |
| `docker compose logs -f` | Follow live container logs |
| `docker compose restart` | Restart all services |
| `docker compose stop` | Stop containers without deleting volumes |
| `docker compose down` | Remove containers and network (preserves named volumes) |
