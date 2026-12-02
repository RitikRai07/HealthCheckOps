import json
import os
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from .auth import hash_password
from .config import RUNTIME_MODE
from .models import (
    AppSetting,
    Incident,
    Notification,
    PuppetReport,
    RecoveryAction,
    Server,
    ServiceCheck,
    SystemLog,
    User,
)


def seed_database(db: Session) -> None:
    """Seed initial demo data if the database is empty.

    All seeded infrastructure entities are marked is_simulated=True so the UI
    can clearly badge them as demonstration data until real infrastructure is wired.
    """
    if db.query(User).count() == 0:
        users = [
            User(
                email="admin@healthcheckops.io",
                full_name="Platform Admin",
                role="admin",
                hashed_password=hash_password("Admin@123"),
                avatar_color="#10B981",
            ),
            User(
                email="viewer@healthcheckops.io",
                full_name="Operations Viewer",
                role="viewer",
                hashed_password=hash_password("Viewer@123"),
                avatar_color="#3B82F6",
            ),
        ]
        db.add_all(users)
        db.commit()

    if db.query(Server).count() == 0:
        if RUNTIME_MODE == "docker":
            managed = Server(
                hostname="managed-node",
                display_name="Docker Managed Ubuntu Node",
                ip_address="managed-node",
                private_ip="healthcheckops-network",
                region="docker-local",
                instance_id="hcops-managed-node",
                instance_type="Docker Container (Ubuntu 24.04)",
                os="Ubuntu 24.04 LTS (Container)",
                role="Apache2 + Puppet Agent + NRPE (Container Telemetry)",
                status="online",
                cpu_pct=0.0,
                ram_used_gb=0.0,
                ram_total_gb=0.0,
                disk_used_gb=0.0,
                disk_total_gb=0.0,
                network_in_mbps=0.0,
                network_out_mbps=0.0,
                http_response_ms=0.0,
                uptime_seconds=0,
                load_avg="awaiting nagios check",
                apache_status="active",
                ssh_status="active",
                puppet_env="production",
                puppet_last_run="pending sync",
                maintenance_mode=False,
                is_simulated=False,
                data_source="unavailable",
            )
            db.add(managed)
            db.commit()
            servers = []
        else:
            servers = [
                Server(
                    hostname="hc-ctrl-01",
                display_name="Monitoring & Automation Controller",
                ip_address="13.234.112.18",
                private_ip="10.24.1.10",
                region="ap-south-1a",
                instance_id="i-08a4c1e9f2b1001",
                instance_type="t3.medium",
                os="Ubuntu 24.04 LTS",
                role="Nagios + Puppet + Ansible Controller",
                status="online",
                cpu_pct=31.4,
                ram_used_gb=3.8,
                ram_total_gb=8.0,
                disk_used_gb=34.2,
                disk_total_gb=100.0,
                network_in_mbps=22.4,
                network_out_mbps=18.1,
                http_response_ms=24.0,
                uptime_seconds=2419200,
                load_avg="0.44, 0.49, 0.41",
                apache_status="active",
                ssh_status="active",
                puppet_env="production",
                puppet_last_run="2m ago",
                maintenance_mode=False,
                is_simulated=True,
            ),
            Server(
                hostname="hc-web-01",
                display_name="Primary Apache Web Node",
                ip_address="3.110.84.205",
                private_ip="10.24.1.21",
                region="ap-south-1a",
                instance_id="i-08a4c1e9f2b1002",
                instance_type="t3.small",
                os="Ubuntu 24.04 LTS",
                role="Managed Apache Server",
                status="online",
                cpu_pct=34.8,
                ram_used_gb=2.4,
                ram_total_gb=4.0,
                disk_used_gb=27.6,
                disk_total_gb=80.0,
                network_in_mbps=48.6,
                network_out_mbps=61.2,
                http_response_ms=38.0,
                uptime_seconds=1814400,
                load_avg="0.62, 0.58, 0.51",
                apache_status="active",
                ssh_status="active",
                puppet_env="production",
                puppet_last_run="4m ago",
                maintenance_mode=False,
                is_simulated=True,
            ),
            Server(
                hostname="hc-web-02",
                display_name="Secondary Apache Web Node",
                ip_address="15.206.42.91",
                private_ip="10.24.1.22",
                region="ap-south-1b",
                instance_id="i-08a4c1e9f2b1003",
                instance_type="t3.small",
                os="Ubuntu 24.04 LTS",
                role="Managed Apache Server",
                status="online",
                cpu_pct=29.2,
                ram_used_gb=2.1,
                ram_total_gb=4.0,
                disk_used_gb=24.1,
                disk_total_gb=80.0,
                network_in_mbps=39.1,
                network_out_mbps=49.5,
                http_response_ms=41.0,
                uptime_seconds=1814400,
                load_avg="0.51, 0.47, 0.44",
                apache_status="active",
                ssh_status="active",
                puppet_env="production",
                puppet_last_run="5m ago",
                maintenance_mode=False,
                is_simulated=True,
            ),
            Server(
                hostname="hc-api-01",
                display_name="Application API Gateway",
                ip_address="52.66.198.74",
                private_ip="10.24.1.31",
                region="ap-south-1a",
                instance_id="i-08a4c1e9f2b1004",
                instance_type="t3.medium",
                os="Ubuntu 24.04 LTS",
                role="API & Health Probe Node",
                status="degraded",
                cpu_pct=78.6,
                ram_used_gb=6.3,
                ram_total_gb=8.0,
                disk_used_gb=56.4,
                disk_total_gb=100.0,
                network_in_mbps=84.2,
                network_out_mbps=79.5,
                http_response_ms=412.0,
                uptime_seconds=950400,
                load_avg="2.48, 2.15, 1.88",
                apache_status="degraded",
                ssh_status="active",
                puppet_env="production",
                puppet_last_run="7m ago",
                maintenance_mode=False,
                is_simulated=True,
            ),
            Server(
                hostname="hc-db-01",
                display_name="Telemetry & State Store",
                ip_address="13.127.65.140",
                private_ip="10.24.1.41",
                region="ap-south-1b",
                instance_id="i-08a4c1e9f2b1005",
                instance_type="t3.medium",
                os="Ubuntu 24.04 LTS",
                role="Managed Data Node",
                status="online",
                cpu_pct=42.1,
                ram_used_gb=5.4,
                ram_total_gb=8.0,
                disk_used_gb=64.0,
                disk_total_gb=160.0,
                network_in_mbps=31.0,
                network_out_mbps=28.4,
                http_response_ms=19.0,
                uptime_seconds=3110400,
                load_avg="0.92, 0.87, 0.80",
                apache_status="active",
                ssh_status="active",
                puppet_env="production",
                puppet_last_run="3m ago",
                maintenance_mode=False,
                is_simulated=True,
            ),
            Server(
                hostname="hc-stg-01",
                display_name="Staging Verification Node",
                ip_address="3.109.14.88",
                private_ip="10.24.2.15",
                region="ap-south-1b",
                instance_id="i-08a4c1e9f2b1006",
                instance_type="t3.micro",
                os="Ubuntu 24.04 LTS",
                role="Pre-Prod Puppet Canary",
                status="maintenance",
                cpu_pct=12.5,
                ram_used_gb=0.9,
                ram_total_gb=2.0,
                disk_used_gb=16.8,
                disk_total_gb=50.0,
                network_in_mbps=4.2,
                network_out_mbps=3.1,
                http_response_ms=54.0,
                uptime_seconds=432000,
                load_avg="0.18, 0.22, 0.19",
                apache_status="active",
                ssh_status="active",
                puppet_env="staging",
                puppet_last_run="12m ago",
                maintenance_mode=True,
                is_simulated=True,
            ),
        ]
        if servers:
            db.add_all(servers)
            db.commit()

        # Refresh to get IDs
        all_servers = db.query(Server).all()
        checks = []
        for srv in all_servers:
            http_state = "WARNING" if srv.status == "degraded" else "OK"
            cpu_state = "WARNING" if srv.cpu_pct > 70 else "OK"
            checks.extend(
                [
                    ServiceCheck(
                        server_id=srv.id,
                        service_name="Apache HTTP Service",
                        plugin_name="check_http",
                        state=http_state,
                        output=(
                            f"HTTP {'WARNING' if http_state == 'WARNING' else 'OK'}: "
                            f"HTTP/1.1 200 OK - 1420 bytes in {srv.http_response_ms / 1000:.3f}s"
                        ),
                        response_ms=srv.http_response_ms,
                    ),
                    ServiceCheck(
                        server_id=srv.id,
                        service_name="OpenSSH Daemon",
                        plugin_name="check_ssh",
                        state="OK",
                        output="SSH OK - OpenSSH_9.6p1 Ubuntu-3ubuntu13 (protocol 2.0)",
                        response_ms=11.4,
                    ),
                    ServiceCheck(
                        server_id=srv.id,
                        service_name="CPU Load Average",
                        plugin_name="check_nrpe!check_load",
                        state=cpu_state,
                        output=f"{cpu_state} - load average: {srv.load_avg}",
                        response_ms=8.2,
                    ),
                    ServiceCheck(
                        server_id=srv.id,
                        service_name="Memory Utilization",
                        plugin_name="check_nrpe!check_mem",
                        state="OK",
                        output=f"OK - {srv.ram_used_gb:.1f} GB / {srv.ram_total_gb:.1f} GB RAM used",
                        response_ms=7.6,
                    ),
                    ServiceCheck(
                        server_id=srv.id,
                        service_name="Disk Space /",
                        plugin_name="check_nrpe!check_disk",
                        state="OK",
                        output=f"DISK OK - free space: / {srv.disk_total_gb - srv.disk_used_gb:.1f} GB",
                        response_ms=6.1,
                    ),
                    ServiceCheck(
                        server_id=srv.id,
                        service_name="Puppet Agent Compliance",
                        plugin_name="check_puppet_agent",
                        state="OK",
                        output=f"OK - Catalog applied cleanly ({srv.puppet_env}, {srv.puppet_last_run})",
                        response_ms=14.0,
                    ),
                ]
            )
        if RUNTIME_MODE != "docker":
            db.add_all(checks)
            db.commit()

    if db.query(Incident).count() == 0 and RUNTIME_MODE != "docker":
        now = datetime.now(timezone.utc)
        web1 = db.query(Server).filter(Server.hostname == "hc-web-01").first()
        api1 = db.query(Server).filter(Server.hostname == "hc-api-01").first()
        web2 = db.query(Server).filter(Server.hostname == "hc-web-02").first()
        incidents = [
            Incident(
                code="INC-2401",
                server_id=api1.id if api1 else None,
                server_hostname="hc-api-01",
                service_name="Apache HTTP Service",
                severity="WARNING",
                status="ACKNOWLEDGED",
                response_mode="Awaiting Operator / Threshold Watch",
                title="Elevated HTTP response latency on hc-api-01",
                description="Nagios check_http observed response times averaging 412ms (>400ms warning threshold) alongside 78.6% CPU load.",
                detected_at=now - timedelta(minutes=18),
                mttr_seconds=None,
                is_simulated=True,
            ),
            Incident(
                code="INC-2400",
                server_id=web1.id if web1 else None,
                server_hostname="hc-web-01",
                service_name="Apache HTTP Service",
                severity="CRITICAL",
                status="RESOLVED",
                response_mode="Event-Handler -> Ansible",
                title="Apache2 daemon stopped unexpectedly on hc-web-01",
                description="Nagios check_http returned CRITICAL (Connection refused on port 80). Restricted event-handler invoked recover_apache.yml.",
                detected_at=now - timedelta(hours=3, minutes=12),
                resolved_at=now - timedelta(hours=3, minutes=11, seconds=51),
                mttr_seconds=9,
                is_simulated=True,
            ),
            Incident(
                code="INC-2399",
                server_id=web2.id if web2 else None,
                server_hostname="hc-web-02",
                service_name="Disk Space /",
                severity="WARNING",
                status="RESOLVED",
                response_mode="Event-Handler -> Ansible",
                title="Apache access log volume crossed 82% threshold",
                description="Nagios check_disk triggered cleanup_disk_cache.yml to compress rotated logs and reclaim 14.2 GB.",
                detected_at=now - timedelta(hours=14),
                resolved_at=now - timedelta(hours=13, minutes=59, seconds=46),
                mttr_seconds=14,
                is_simulated=True,
            ),
            Incident(
                code="INC-2398",
                server_id=web1.id if web1 else None,
                server_hostname="hc-web-01",
                service_name="OpenSSH Daemon",
                severity="CRITICAL",
                status="RESOLVED",
                response_mode="Event-Handler -> Ansible",
                title="SSH handshake timeout detected on hc-web-01",
                description="check_ssh failed 3 consecutive checks; Ansible restart_ssh.yml validated sshd_config and restored service.",
                detected_at=now - timedelta(days=1, hours=5),
                resolved_at=now - timedelta(days=1, hours=4, minutes=59, seconds=52),
                mttr_seconds=8,
                is_simulated=True,
            ),
        ]
        db.add_all(incidents)
        db.commit()

    if db.query(RecoveryAction).count() == 0 and RUNTIME_MODE != "docker":
        now = datetime.now(timezone.utc)
        inc_2400 = db.query(Incident).filter(Incident.code == "INC-2400").first()
        inc_2399 = db.query(Incident).filter(Incident.code == "INC-2399").first()
        web1 = db.query(Server).filter(Server.hostname == "hc-web-01").first()
        web2 = db.query(Server).filter(Server.hostname == "hc-web-02").first()

        steps_apache = [
            {"step": "Nagios HARD CRITICAL confirmed (3/3 checks)", "status": "done", "duration": "0.4s"},
            {"step": "Restricted event-handler authorized recover_apache.yml", "status": "done", "duration": "0.6s"},
            {"step": "Ansible validated apache2ctl configtest (Syntax OK)", "status": "done", "duration": "1.1s"},
            {"step": "Ansible executed systemctl restart apache2", "status": "done", "duration": "1.6s"},
            {"step": "Nagios re-check verified HTTP 200 OK on /healthz", "status": "done", "duration": "0.5s"},
        ]
        steps_disk = [
            {"step": "Nagios check_disk warning (>80%)", "status": "done", "duration": "0.3s"},
            {"step": "Invoked cleanup_disk_cache.yml on hc-web-02", "status": "done", "duration": "0.7s"},
            {"step": "Rotated & gzipped /var/log/apache2/*.log", "status": "done", "duration": "4.2s"},
            {"step": "Nagios re-check confirmed 30.1% disk usage", "status": "done", "duration": "0.8s"},
        ]

        recoveries = [
            RecoveryAction(
                run_id="REC-9042",
                incident_id=inc_2400.id if inc_2400 else None,
                server_id=web1.id if web1 else None,
                server_hostname="hc-web-01",
                playbook_name="recover_apache.yml",
                trigger_source="Nagios Event Handler",
                status="SUCCESS",
                steps_json=json.dumps(steps_apache),
                command_output=(
                    "PLAY [Controlled Apache Service Recovery] *****\n"
                    "TASK [Verify Apache configuration syntax] ok: [hc-web-01]\n"
                    "TASK [Restart Apache2 service] changed: [hc-web-01]\n"
                    "TASK [Verify HTTP /healthz responds 200 OK] ok: [hc-web-01]\n"
                    "PLAY RECAP: hc-web-01 : ok=4 changed=1 unreachable=0 failed=0"
                ),
                duration_ms=4200,
                verified=True,
                triggered_by="nagios-event-handler",
                created_at=now - timedelta(hours=3, minutes=12),
                is_simulated=True,
            ),
            RecoveryAction(
                run_id="REC-9041",
                incident_id=inc_2399.id if inc_2399 else None,
                server_id=web2.id if web2 else None,
                server_hostname="hc-web-02",
                playbook_name="cleanup_disk_cache.yml",
                trigger_source="Nagios Event Handler",
                status="SUCCESS",
                steps_json=json.dumps(steps_disk),
                command_output=(
                    "PLAY [Cleanup Safe Disk Caches] *****\n"
                    "TASK [Rotate Apache logs] changed: [hc-web-02]\n"
                    "TASK [Prune apt package cache] changed: [hc-web-02]\n"
                    "PLAY RECAP: hc-web-02 : ok=3 changed=2 unreachable=0 failed=0"
                ),
                duration_ms=6000,
                verified=True,
                triggered_by="nagios-event-handler",
                created_at=now - timedelta(hours=14),
                is_simulated=True,
            ),
        ]
        db.add_all(recoveries)
        db.commit()

    if db.query(SystemLog).count() == 0:
        if RUNTIME_MODE == "docker":
            db.add(
                SystemLog(
                    level="INFO",
                    source="System",
                    server_hostname="hcops-backend",
                    message="HealthCheckOps started in Local Docker Container Mode (awaiting Nagios & Puppet live reports).",
                    is_simulated=False,
                )
            )
            db.commit()
        else:
            now = datetime.now(timezone.utc)
            logs = [
                SystemLog(
                    timestamp=now - timedelta(minutes=2),
                    level="INFO",
                    source="Puppet",
                    server_hostname="hc-web-01",
                    message="Applied catalog in 1.42 seconds (0 drift corrections required).",
                    details="Environment: production | Manifest: role::web_server",
                ),
                SystemLog(
                    timestamp=now - timedelta(minutes=6),
                    level="WARN",
                    source="Nagios",
                    server_hostname="hc-api-01",
                    message="SERVICE ALERT: hc-api-01;Apache HTTP Service;WARNING;SOFT;1;Response 412ms",
                    details="Threshold warning > 400ms. Monitoring retry interval 15s.",
                ),
                SystemLog(
                    timestamp=now - timedelta(hours=3, minutes=12),
                    level="ERROR",
                    source="Nagios",
                    server_hostname="hc-web-01",
                    message="SERVICE ALERT: hc-web-01;Apache HTTP Service;CRITICAL;HARD;3;Connection refused",
                    details="Triggered restricted event handler: trigger_ansible_apache_recovery",
                ),
                SystemLog(
                    timestamp=now - timedelta(hours=3, minutes=11),
                    level="SUCCESS",
                    source="Ansible",
                    server_hostname="hc-web-01",
                    message="Playbook recover_apache.yml succeeded in 4.2s; HTTP 200 OK verified.",
                    details="REC-9042 completed with changed=1, failed=0.",
                ),
                SystemLog(
                    timestamp=now - timedelta(hours=8),
                    level="INFO",
                    source="Terraform",
                    server_hostname="hc-ctrl-01",
                    message="Loaded Phase 1 local infrastructure blueprint (AWS deployment deferred).",
                    details="7 planned resources validated against hashicorp/aws provider schema.",
                ),
            ]
            db.add_all(logs)
            db.commit()

    if db.query(Notification).count() == 0:
        if RUNTIME_MODE == "docker":
            db.add(
                Notification(
                    title="Local Docker Mode Active",
                    message="Connected to Nagios Core, Puppet Server, Ansible Worker, and Managed Ubuntu Node on healthcheckops-network.",
                    severity="info",
                    category="system",
                    read=False,
                )
            )
            db.commit()
        else:
            now = datetime.now(timezone.utc)
            notifs = [
                Notification(
                    title="Warning: Elevated Latency on hc-api-01",
                    message="Nagios check_http reported 412ms average response time (Demo telemetry).",
                    severity="warning",
                    category="nagios",
                    read=False,
                    created_at=now - timedelta(minutes=18),
                ),
                Notification(
                    title="Auto Recovery Succeeded: hc-web-01",
                    message="Ansible playbook recover_apache.yml restored Apache HTTP in 4.2s (INC-2400).",
                    severity="success",
                    category="ansible",
                    read=False,
                    created_at=now - timedelta(hours=3, minutes=11),
                ),
                Notification(
                    title="Simulation Mode Active",
                    message="HealthCheckOps is running in Phase 1 Demo/Simulation mode. AWS deployment is not active yet.",
                    severity="info",
                    category="system",
                    read=True,
                    created_at=now - timedelta(hours=6),
                ),
            ]
            db.add_all(notifs)
            db.commit()

    if db.query(AppSetting).count() == 0:
        defaults = {
            "demo_mode": "false" if RUNTIME_MODE == "docker" else "true",
            "auto_recovery_enabled": "true",
            "recovery_approval_mode": "auto",
            "recovery_cooldown_sec": os.getenv("RECOVERY_COOLDOWN_SEC", "30" if RUNTIME_MODE == "docker" else "120"),
            "recovery_max_retries": os.getenv("RECOVERY_MAX_RETRIES", "5" if RUNTIME_MODE == "docker" else "3"),
            "puppet_coordination_paused": "false",
            "nagios_check_interval_sec": "60",
            "max_retry_attempts": "3",
            "approved_services": json.dumps(["apache2", "ssh", "nrpe"]),
            "alert_email": "ops-alerts@healthcheckops.io",
            "maintenance_banner": "false",
        }
        for k, v in defaults.items():
            db.add(AppSetting(key=k, value=v))
        db.commit()

    if db.query(PuppetReport).count() == 0 and RUNTIME_MODE != "docker":
        now = datetime.now(timezone.utc)
        reports = [
            PuppetReport(
                hostname="hc-web-01",
                environment="production",
                status="unchanged",
                changed_resources=0,
                failed_resources=0,
                total_resources=51,
                config_version="2026.11.30-r4",
                drift_details_json="[]",
                errors_json="[]",
                data_source="simulated",
                reported_at=now - timedelta(minutes=4),
            ),
            PuppetReport(
                hostname="hc-web-02",
                environment="production",
                status="changed",
                changed_resources=1,
                failed_resources=0,
                total_resources=51,
                config_version="2026.11.30-r4",
                drift_details_json=json.dumps(["Service[apache2]/ensure: corrected stopped -> running (drift remediated)"]),
                errors_json="[]",
                data_source="simulated",
                reported_at=now - timedelta(minutes=19),
            ),
            PuppetReport(
                hostname="hc-ctrl-01",
                environment="production",
                status="unchanged",
                changed_resources=0,
                failed_resources=0,
                total_resources=38,
                config_version="2026.11.30-r4",
                drift_details_json="[]",
                errors_json="[]",
                data_source="simulated",
                reported_at=now - timedelta(minutes=2),
            ),
        ]
        db.add_all(reports)
        db.commit()
