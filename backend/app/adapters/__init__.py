"""Modular service adapters for Terraform, Puppet, Nagios Core, and Ansible."""

from .ansible_adapter import AnsibleAdapter
from .nagios_adapter import NagiosAdapter
from .puppet_adapter import PuppetAdapter
from .terraform_adapter import TerraformAdapter

_terraform = TerraformAdapter(live_enabled=False)
_puppet = PuppetAdapter(live_enabled=False)
_nagios = NagiosAdapter(live_enabled=False)
_ansible = AnsibleAdapter(live_enabled=False)


def get_terraform_overview():
    return _terraform.get_overview()


def get_puppet_overview():
    return _puppet.get_overview()


def get_nagios_overview():
    return _nagios.get_overview()


def get_ansible_overview():
    return _ansible.get_overview()
