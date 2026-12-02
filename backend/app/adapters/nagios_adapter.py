from typing import Any, Dict
from .base import BaseServiceAdapter


class NagiosAdapter(BaseServiceAdapter):
    tool_name = "Nagios Core"

    def get_overview(self) -> Dict[str, Any]:
        return {
            **self.get_metadata(),
            "nagios_version": "Nagios Core 4.5.4",
            "controller_host": "hc-ctrl-01",
            "check_interval": "60s (15s retry on soft state)",
            "event_handler_mode": "Restricted & Controlled Integration",
            "architecture_note": (
                "Nagios Core detects and reports failures; it does not natively execute Ansible playbooks "
                "as a general-purpose automation engine. A restricted Nagios event-handler invokes only "
                "approved Ansible recovery playbooks with dedicated least-privilege credentials."
            ),
            "plugins": [
                {"name": "check_http", "target": "Apache HTTP (:80/:443)", "threshold": "warn > 400ms, crit > 1500ms or non-200"},
                {"name": "check_ssh", "target": "OpenSSH (:22)", "threshold": "crit if handshake timeout > 5s"},
                {"name": "check_nrpe!check_load", "target": "CPU Load Average", "threshold": "warn > 2.5, crit > 4.0"},
                {"name": "check_nrpe!check_mem", "target": "RAM Utilization", "threshold": "warn > 80%, crit > 92%"},
                {"name": "check_nrpe!check_disk", "target": "Root Filesystem /", "threshold": "warn > 80%, crit > 90%"},
                {"name": "check_apache_health.py", "target": "Custom Python Health Plugin", "threshold": "Verifies /healthz JSON & worker count"},
            ],
            "config_snippet": """# /usr/local/nagios/etc/objects/hc-web-01.cfg
define service {
    use                     generic-service
    host_name               hc-web-01
    service_description     Apache HTTP Service
    check_command           check_http!-u /healthz -w 0.5 -c 1.5
    max_check_attempts      3
    check_interval          1
    retry_interval          0.25
    event_handler           trigger_ansible_apache_recovery
    event_handler_enabled   1
}""",
        }
