from typing import Any, Dict
from .base import BaseServiceAdapter


class AnsibleAdapter(BaseServiceAdapter):
    tool_name = "Ansible"

    def get_overview(self) -> Dict[str, Any]:
        return {
            **self.get_metadata(),
            "ansible_version": "ansible-core 2.17.6",
            "control_node": "hc-ctrl-01",
            "execution_policy": "Allowlisted Recovery Playbooks Only",
            "playbooks": [
                {
                    "name": "recover_apache.yml",
                    "target_group": "web_servers",
                    "approved_actions": ["systemctl restart apache2", "verify HTTP 200 on /healthz", "log recovery timestamp"],
                    "avg_duration_sec": 4.2,
                    "success_rate": 99.1,
                    "description": "Controlled recovery playbook invoked when Nagios reports HARD CRITICAL on Apache HTTP.",
                },
                {
                    "name": "restart_ssh.yml",
                    "target_group": "all_managed",
                    "approved_actions": ["sshd -t config check", "systemctl restart ssh", "verify TCP/22 handshake"],
                    "avg_duration_sec": 2.8,
                    "success_rate": 100.0,
                    "description": "Validates sshd configuration and safely restarts OpenSSH daemon.",
                },
                {
                    "name": "cleanup_disk_cache.yml",
                    "target_group": "all_managed",
                    "approved_actions": ["rotate /var/log/apache2", "prune apt cache", "verify disk < 80%"],
                    "avg_duration_sec": 6.5,
                    "success_rate": 97.5,
                    "description": "Frees safe temporary caches and rotates compressed logs when disk utilization crosses warning threshold.",
                },
                {
                    "name": "verify_puppet_state.yml",
                    "target_group": "all_managed",
                    "approved_actions": ["puppet agent --test --noop", "report drift status"],
                    "avg_duration_sec": 8.1,
                    "success_rate": 98.8,
                    "description": "Audits managed nodes for configuration drift without unapproved mutations.",
                },
            ],
            "playbook_snippet": """# ansible/playbooks/recover_apache.yml
- name: Controlled Apache Service Recovery
  hosts: "{{ target_host | default('hc-web-01') }}"
  become: true
  tasks:
    - name: Verify Apache configuration syntax
      ansible.builtin.command: apache2ctl configtest
      changed_when: false

    - name: Restart Apache2 service
      ansible.builtin.service:
        name: apache2
        state: restarted

    - name: Verify HTTP /healthz responds 200 OK
      ansible.builtin.uri:
        url: "http://127.0.0.1/healthz"
        status_code: 200
      retries: 4
      delay: 2""",
        }
