import os
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

import httpx

BACKEND_DIR = Path(__file__).resolve().parent.parent
TEST_DB = Path(tempfile.gettempdir()) / "healthcheckops_test.db"
BASE_URL = "http://127.0.0.1:8019"


class HealthCheckOpsAPITest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if TEST_DB.exists():
            TEST_DB.unlink()
        env = os.environ.copy()
        env["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
        cls.server_proc = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "app.main:app",
                "--app-dir",
                str(BACKEND_DIR),
                "--host",
                "127.0.0.1",
                "--port",
                "8019",
                "--log-level",
                "warning",
            ],
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        cls.client = httpx.Client(base_url=BASE_URL, timeout=10.0)
        for _ in range(40):
            try:
                r = cls.client.get("/api/health")
                if r.status_code == 200:
                    break
            except Exception:
                time.sleep(0.25)
        else:
            cls.tearDownClass()
            raise RuntimeError("Ephemeral FastAPI test server failed to start on port 8019")

        admin_res = cls.client.post(
            "/api/auth/login",
            json={"email": "admin@healthcheckops.io", "password": "Admin@123"},
        )
        assert admin_res.status_code == 200, admin_res.text
        cls.admin_headers = {"Authorization": f"Bearer {admin_res.json()['access_token']}"}

        viewer_res = cls.client.post(
            "/api/auth/login",
            json={"email": "viewer@healthcheckops.io", "password": "Viewer@123"},
        )
        assert viewer_res.status_code == 200, viewer_res.text
        cls.viewer_headers = {"Authorization": f"Bearer {viewer_res.json()['access_token']}"}

    @classmethod
    def tearDownClass(cls):
        if hasattr(cls, "client"):
            cls.client.close()
        if hasattr(cls, "server_proc"):
            cls.server_proc.terminate()
            cls.server_proc.wait(timeout=5)
        if TEST_DB.exists():
            try:
                TEST_DB.unlink()
            except OSError:
                pass

    def test_01_health_and_unauthenticated_guard(self):
        health = self.client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["aws_deployed"], False)

        unauth = self.client.get("/api/dashboard/overview")
        self.assertEqual(unauth.status_code, 401)

    def test_02_register_and_password_reset_flow(self):
        reg = self.client.post(
            "/api/auth/register",
            json={
                "full_name": "QA Operator",
                "email": "qa@healthcheckops.io",
                "password": "QaPassword123",
                "role": "viewer",
            },
        )
        self.assertEqual(reg.status_code, 201)
        forgot = self.client.post("/api/auth/forgot-password", json={"email": "qa@healthcheckops.io"})
        self.assertEqual(forgot.status_code, 200)
        reset_token = forgot.json()["demo_reset_token"]
        self.assertTrue(reset_token)

        reset = self.client.post(
            "/api/auth/reset-password",
            json={
                "email": "qa@healthcheckops.io",
                "reset_token": reset_token,
                "new_password": "NewQaPassword123",
            },
        )
        self.assertEqual(reset.status_code, 200)

    def test_03_rbac_viewer_blocked_from_admin_actions(self):
        res = self.client.post(
            "/api/simulation/execute",
            json={"failure_type": "apache_stop"},
            headers=self.viewer_headers,
        )
        self.assertEqual(res.status_code, 403)

        res2 = self.client.put(
            "/api/settings",
            json={"settings": {"nagios_check_interval_sec": "30"}},
            headers=self.viewer_headers,
        )
        self.assertEqual(res2.status_code, 403)

    def test_04_dashboard_and_search(self):
        for tr in ("15m", "1h", "6h", "24h", "7d"):
            res = self.client.get(f"/api/dashboard/overview?time_range={tr}", headers=self.viewer_headers)
            self.assertEqual(res.status_code, 200)
            body = res.json()
            self.assertTrue(body["is_simulated"])
            self.assertGreater(body["kpis"]["total_servers"], 0)

        search = self.client.get("/api/dashboard/search?q=hc-web-01", headers=self.viewer_headers)
        self.assertEqual(search.status_code, 200)
        self.assertGreaterEqual(len(search.json()["servers"]), 1)

    def test_05_servers_services_and_maintenance(self):
        res = self.client.get("/api/servers", headers=self.viewer_headers)
        self.assertEqual(res.status_code, 200)
        servers = res.json()["servers"]
        self.assertGreaterEqual(len(servers), 6)

        detail = self.client.get(f"/api/servers/{servers[0]['id']}", headers=self.viewer_headers)
        self.assertEqual(detail.status_code, 200)
        self.assertIn("cpu_cores", detail.json())

        maint = self.client.post(
            f"/api/servers/{servers[1]['id']}/maintenance",
            json={"enabled": True, "reason": "API Test"},
            headers=self.admin_headers,
        )
        self.assertEqual(maint.status_code, 200)
        self.assertTrue(maint.json()["server"]["maintenance_mode"])

        maint_off = self.client.post(
            f"/api/servers/{servers[1]['id']}/maintenance",
            json={"enabled": False, "reason": "API Test End"},
            headers=self.admin_headers,
        )
        self.assertEqual(maint_off.status_code, 200)
        self.assertFalse(maint_off.json()["server"]["maintenance_mode"])

        services = self.client.get("/api/services", headers=self.viewer_headers)
        self.assertEqual(services.status_code, 200)
        self.assertGreater(len(services.json()["services"]), 0)

    def test_06_integrations_adapters_report_demo_mode(self):
        for tool in ("terraform", "puppet", "nagios", "ansible"):
            res = self.client.get(f"/api/integrations/{tool}", headers=self.viewer_headers)
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.json()["data_mode"], "demo")
            self.assertFalse(res.json()["live_infrastructure_connected"])

    def test_07_allowlist_simulation_and_incidents(self):
        blocked = self.client.post(
            "/api/recovery/run",
            json={"server_id": 2, "playbook_name": "arbitrary_evil.yml"},
            headers=self.admin_headers,
        )
        self.assertEqual(blocked.status_code, 403)

        sim = self.client.post(
            "/api/simulation/execute",
            json={"failure_type": "apache_stop"},
            headers=self.admin_headers,
        )
        self.assertEqual(sim.status_code, 200)
        self.assertTrue(sim.json()["is_simulated"])
        self.assertEqual(len(sim.json()["stages"]), 6)

        incs = self.client.get("/api/incidents", headers=self.viewer_headers)
        self.assertEqual(incs.status_code, 200)
        self.assertGreater(len(incs.json()["incidents"]), 0)

    def test_08_csv_exports_notifications_and_logs(self):
        for rtype in ("servers", "incidents", "recoveries", "logs"):
            res = self.client.get(f"/api/reports/export?report_type={rtype}", headers=self.viewer_headers)
            self.assertEqual(res.status_code, 200)
            self.assertIn("text/csv", res.headers["content-type"])

        logs = self.client.get("/api/logs", headers=self.viewer_headers)
        self.assertEqual(logs.status_code, 200)
        self.assertGreater(len(logs.json()["logs"]), 0)

        notifs = self.client.get("/api/notifications", headers=self.viewer_headers)
        self.assertEqual(notifs.status_code, 200)
        self.assertIn("notifications", notifs.json())

    def test_09_puppet_nagios_ingestion_and_guardrails(self):
        agent_headers = {"X-HealthCheckOps-Agent-Key": "hcops-agent-shared-key"}

        # 1. Live Puppet catalog report ingestion
        pup = self.client.post(
            "/api/integrations/puppet/report",
            json={
                "hostname": "hc-web-01",
                "environment": "production",
                "status": "changed",
                "changed_resources": 1,
                "failed_resources": 0,
                "total_resources": 51,
                "config_version": "2026.11.30-r5",
                "drift_details": ["File[/var/www/healthcheckops/index.html]: restored checksum"],
            },
            headers=agent_headers,
        )
        self.assertEqual(pup.status_code, 200)
        self.assertEqual(pup.json()["data_source"], "live")

        # 2. Live Nagios telemetry ingestion (OK with perfdata)
        nag_ok = self.client.post(
            "/api/integrations/nagios/ingest",
            json={
                "hostname": "hc-web-01",
                "service_name": "Apache HTTP Service",
                "state": "OK",
                "state_type": "HARD",
                "attempt": 1,
                "output": "HTTP OK: 200 OK in 28.4ms",
                "perfdata": "response_ms=28.4;400;1500;0 cpu=22.5%;75;90;0;100",
                "trigger_recovery": False,
            },
            headers=agent_headers,
        )
        self.assertEqual(nag_ok.status_code, 200)
        self.assertEqual(nag_ok.json()["data_source"], "live")

        # 3a. Live Nagios HARD CRITICAL on hc-web-01 (recently recovered in test_07) triggers cooldown guardrail
        nag_crit = self.client.post(
            "/api/integrations/nagios/ingest",
            json={
                "hostname": "hc-web-01",
                "service_name": "Apache HTTP Service",
                "state": "CRITICAL",
                "state_type": "HARD",
                "attempt": 3,
                "output": "HTTP CRITICAL: Connection refused",
                "trigger_recovery": True,
            },
            headers=agent_headers,
        )
        self.assertEqual(nag_crit.status_code, 200)
        self.assertTrue(nag_crit.json()["incident_code"])
        self.assertTrue(nag_crit.json()["recovery"]["blocked"])

        # 3b. Live Nagios HARD CRITICAL on hc-web-02 attempts live Ansible (fails honestly without live inventory)
        nag_crit2 = self.client.post(
            "/api/integrations/nagios/ingest",
            json={
                "hostname": "hc-web-02",
                "service_name": "Apache HTTP Service",
                "state": "CRITICAL",
                "state_type": "HARD",
                "attempt": 3,
                "output": "HTTP CRITICAL: Connection refused",
                "trigger_recovery": True,
            },
            headers=agent_headers,
        )
        self.assertEqual(nag_crit2.status_code, 200)
        self.assertEqual(nag_crit2.json()["recovery"]["status"], "FAILED")

        # 4. Integration status & guardrails & Puppet pause coordination
        status = self.client.get("/api/integrations/status", headers=self.viewer_headers)
        self.assertEqual(status.status_code, 200)
        self.assertGreaterEqual(status.json()["counts"]["live"], 1)

        pause = self.client.post(
            "/api/recovery/puppet-coordination",
            json={"paused": True},
            headers=self.admin_headers,
        )
        self.assertEqual(pause.status_code, 200)
        self.assertTrue(pause.json()["puppet_coordination_paused"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
