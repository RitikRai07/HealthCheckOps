from typing import Any, Dict
from .base import BaseServiceAdapter


class TerraformAdapter(BaseServiceAdapter):
    tool_name = "Terraform"

    def get_overview(self) -> Dict[str, Any]:
        return {
            **self.get_metadata(),
            "workspace": "healthcheckops-aws-prod (demo)",
            "terraform_version": "1.9.8",
            "backend": "local / s3-ready (Phase 1 blueprint — not deployed yet)",
            "aws_region": "ap-south-1",
            "vpc_cidr": "10.24.0.0/16",
            "state_serial": 14,
            "last_plan_status": "Blueprint validated (awaiting AWS deployment approval)",
            "resources": [
                {
                    "address": "aws_vpc.healthcheck_vpc",
                    "type": "aws_vpc",
                    "name": "healthcheckops-vpc",
                    "provider": "hashicorp/aws",
                    "status": "planned",
                    "details": "CIDR 10.24.0.0/16, DNS hostnames enabled",
                },
                {
                    "address": "aws_subnet.public_az1",
                    "type": "aws_subnet",
                    "name": "hc-public-subnet-1a",
                    "provider": "hashicorp/aws",
                    "status": "planned",
                    "details": "10.24.1.0/24 in ap-south-1a",
                },
                {
                    "address": "aws_security_group.controller_sg",
                    "type": "aws_security_group",
                    "name": "hc-controller-sg",
                    "provider": "hashicorp/aws",
                    "status": "planned",
                    "details": "Ingress 22/TCP (Admin), 80/443 (Nagios Web UI), 8140 (Puppet from VPC)",
                },
                {
                    "address": "aws_security_group.managed_sg",
                    "type": "aws_security_group",
                    "name": "hc-managed-node-sg",
                    "provider": "hashicorp/aws",
                    "status": "planned",
                    "details": "Ingress 80/443 (Apache), 5666 (NRPE from controller), 22 (SSH from controller)",
                },
                {
                    "address": "aws_instance.controller",
                    "type": "aws_instance",
                    "name": "hc-ctrl-01",
                    "provider": "hashicorp/aws",
                    "status": "planned",
                    "details": "Ubuntu 24.04 LTS • t3.medium • Nagios + Puppet Server + Ansible",
                },
                {
                    "address": "aws_instance.managed_app",
                    "type": "aws_instance",
                    "name": "hc-app-01",
                    "provider": "hashicorp/aws",
                    "status": "planned",
                    "details": "Ubuntu 24.04 LTS • t3.small • Apache2 + Puppet Agent + NRPE",
                },
            ],
            "hcl_snippet": """# terraform/main.tf (HealthCheckOps AWS Blueprint)
resource "aws_vpc" "healthcheck_vpc" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  tags = merge(var.common_tags, { Name = "${var.project_name}-vpc" })
}

resource "aws_instance" "controller" {
  ami                         = data.aws_ami.ubuntu_24_04.id
  instance_type               = var.controller_instance_type # t3.medium
  subnet_id                   = aws_subnet.public_az1.id
  vpc_security_group_ids      = [aws_security_group.controller_sg.id]
  associate_public_ip_address = true
  key_name                    = var.ssh_key_name
  tags = merge(var.common_tags, { Name = "hc-ctrl-01", Role = "Controller" })
}

resource "aws_instance" "managed_app" {
  ami                         = data.aws_ami.ubuntu_24_04.id
  instance_type               = var.managed_instance_type # t3.small
  subnet_id                   = aws_subnet.public_az1.id
  vpc_security_group_ids      = [aws_security_group.managed_sg.id]
  associate_public_ip_address = true
  key_name                    = var.ssh_key_name
  tags = merge(var.common_tags, { Name = "hc-app-01", Role = "ManagedAppServer" })
}""",
        }
