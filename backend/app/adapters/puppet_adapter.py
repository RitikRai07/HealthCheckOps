from typing import Any, Dict
from .base import BaseServiceAdapter


class PuppetAdapter(BaseServiceAdapter):
    tool_name = "Puppet"

    def get_overview(self) -> Dict[str, Any]:
        return {
            **self.get_metadata(),
            "puppet_server": "hc-ctrl-01.internal:8140",
            "environment": "production",
            "catalog_version": "2026.11.30-r4",
            "compliance_rate": 98.4,
            "classes": [
                {
                    "name": "role::web_server",
                    "module": "healthcheck_apache",
                    "nodes": 3,
                    "resources": 14,
                    "status": "compliant",
                    "description": "Installs apache2, configures virtual host, enforces systemd service running + enabled.",
                },
                {
                    "name": "profile::base_security",
                    "module": "healthcheck_base",
                    "nodes": 6,
                    "resources": 22,
                    "status": "compliant",
                    "description": "Enforces openssh-server, UFW rules, NTP chrony, and sysadmin SSH authorized keys.",
                },
                {
                    "name": "profile::nagios_nrpe",
                    "module": "healthcheck_monitoring",
                    "nodes": 5,
                    "resources": 9,
                    "status": "compliant",
                    "description": "Deploys Nagios NRPE daemon and custom check_apache_health.py plugin.",
                },
                {
                    "name": "profile::ansible_service_user",
                    "module": "healthcheck_recovery",
                    "nodes": 6,
                    "resources": 6,
                    "status": "compliant",
                    "description": "Provisions restricted 'hc-ansible' service user with scoped sudoers for approved service restarts.",
                },
            ],
            "manifest_snippet": """# puppet/modules/healthcheck_apache/manifests/init.pp
class healthcheck_apache {
  package { 'apache2':
    ensure => installed,
  }

  file { '/var/www/html/index.html':
    ensure  => file,
    mode    => '0644',
    content => template('healthcheck_apache/index.html.erb'),
    require => Package['apache2'],
  }

  service { 'apache2':
    ensure     => running,
    enable     => true,
    hasrestart => true,
    require    => Package['apache2'],
  }
}""",
        }
