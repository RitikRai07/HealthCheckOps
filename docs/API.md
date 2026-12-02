# HealthCheckOps REST API Documentation

- **Base URL:** `http://127.0.0.1:8000`
- **Interactive Swagger UI:** `http://127.0.0.1:8000/docs`
- **OpenAPI Schema:** `http://127.0.0.1:8000/openapi.json`
- **Auth Scheme:** `Authorization: Bearer <JWT>`
- **Data Mode:** Phase 1 runs in `DEMO_SIMULATION` (`is_simulated: true`), cleanly separated from live infrastructure telemetry.

---

## 1. Health & Metadata
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Backend health, mode (`DEMO_SIMULATION`), and `aws_deployed: false` |

## 2. Authentication & Profile
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public | Authenticate with email + password, returns JWT & user object |
| `POST` | `/api/auth/register` | Public | Register a new `admin` or `viewer` account |
| `POST` | `/api/auth/forgot-password` | Public | Generate password reset token (demo token returned in Phase 1) |
| `POST` | `/api/auth/reset-password` | Public | Reset password using generated reset token |
| `GET` | `/api/auth/me` | Bearer | Return authenticated user profile |
| `PATCH` | `/api/auth/me` | Bearer | Update `full_name` and `avatar_color` |

## 3. Dashboard & Search
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard/overview?time_range=24h` | Bearer | Fleet KPIs, time-series (`15m`, `1h`, `6h`, `24h`, `7d`), request distribution, recent incidents & recoveries, heartbeat strip |
| `GET` | `/api/dashboard/search?q=web` | Bearer | Global search across servers, incidents, and system logs |

## 4. Servers & Telemetry
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/servers?status=all&search=` | Bearer | List managed servers and embedded Nagios service checks |
| `GET` | `/api/servers/{server_id}` | Bearer | Detailed server telemetry, 8-core CPU breakdown, service checks, and host logs |
| `POST` | `/api/servers/{server_id}/maintenance` | Admin | Enable/disable maintenance mode and write audit log |
| `POST` | `/api/servers/{server_id}/action` | Admin | Run simulated action (`restart_apache`, `restart_ssh`, `puppet_run`, `health_check`) |

## 5. Service Health, Incidents & Auto Recovery
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/services?state=all` | Bearer | List all Nagios service checks across the fleet |
| `GET` | `/api/incidents?status=all&severity=all&search=` | Bearer | List incidents + summary (`total`, `active`, `resolved`, `critical`, `avg_mttr_seconds`) |
| `POST` | `/api/incidents` | Admin | Log a simulated incident |
| `PATCH` | `/api/incidents/{incident_id}` | Admin | Transition incident (`ACKNOWLEDGED`, `RECOVERING`, `RESOLVED`) |
| `GET` | `/api/recovery` | Bearer | List Ansible recovery history, success metrics, and allowlisted playbooks |
| `POST` | `/api/recovery/run` | Admin | Execute an allowlisted recovery playbook (`recover_apache.yml`, `restart_ssh.yml`, `cleanup_disk_cache.yml`, `verify_puppet_state.yml`) |

## 6. Failure Simulation Lab
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/simulation/state` | Bearer | Fetch target Apache nodes and recent simulation drill history |
| `POST` | `/api/simulation/execute` | Admin | Execute 6-stage simulated failure → Nagios detection → Ansible recovery → verification drill |

## 7. DevOps Stack Adapters
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/integrations/terraform` | Bearer | Terraform VPC/EC2 blueprint & HCL snippet (`data_mode: "demo"`) |
| `GET` | `/api/integrations/puppet` | Bearer | Puppet Server/Agent classes, compliance status & `init.pp` snippet |
| `GET` | `/api/integrations/nagios` | Bearer | Nagios Core plugins, restricted event-handler architecture note & config |
| `GET` | `/api/integrations/ansible` | Bearer | Allowlisted playbooks, inventory & `recover_apache.yml` snippet |

## 8. Logs, Notifications, Analytics, Reports & Settings
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/logs?source=all&level=all&search=` | Bearer | Filtered system & execution audit logs |
| `GET` | `/api/notifications` | Bearer | List notifications and unread count |
| `POST` | `/api/notifications/read-all` | Bearer | Mark all notifications as read |
| `POST` | `/api/notifications/{notif_id}/read` | Bearer | Mark single notification as read |
| `GET` | `/api/analytics` | Bearer | MTTR trend, host uptime/latency comparison, playbook success breakdown |
| `GET` | `/api/reports/export?report_type=servers` | Bearer | Stream CSV export (`servers`, `incidents`, `recoveries`, `logs`) |
| `GET` | `/api/settings` | Bearer | Read control plane settings |
| `PUT` | `/api/settings` | Admin | Update control plane settings |
