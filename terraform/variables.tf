variable "aws_region" {
  description = "AWS region where HealthCheckOps infrastructure will be provisioned."
  type        = string
  default     = "ap-south-1"
}

variable "project_name" {
  description = "Project prefix for resource naming and tags."
  type        = string
  default     = "healthcheckops"
}

variable "environment" {
  description = "Deployment environment label (e.g., dev, staging, prod)."
  type        = string
  default     = "dev"
}

variable "vpc_cidr" {
  description = "CIDR block for the HealthCheckOps VPC."
  type        = string
  default     = "10.24.0.0/16"
}

variable "public_subnet_cidr" {
  description = "CIDR block for the public subnet hosting the controller and managed server."
  type        = string
  default     = "10.24.1.0/24"
}

variable "availability_zone" {
  description = "Optional availability zone override; leave null to let AWS select automatically."
  type        = string
  default     = null
}

variable "admin_cidr" {
  description = "Admin workstation CIDR allowed for SSH (22) and Nagios UI (80/443). Restrict to your public IP/32."
  type        = string
  default     = "0.0.0.0/0"
}

variable "ssh_key_name" {
  description = "Existing AWS EC2 Key Pair name for SSH access."
  type        = string
}

variable "ssh_private_key_path" {
  description = "Local path to the SSH private key (.pem) used in the generated Ansible inventory."
  type        = string
  default     = "~/.ssh/healthcheckops-key.pem"
}

variable "controller_instance_type" {
  description = "EC2 instance type for hc-ctrl-01 (Puppet Server + Nagios Core + Ansible). t3.medium gives 4 GiB RAM needed for Puppet Server JVM."
  type        = string
  default     = "t3.medium"
}

variable "managed_instance_type" {
  description = "EC2 instance type for hc-app-01 (Apache2 + Puppet Agent + NRPE). t3.small balances cost and memory."
  type        = string
  default     = "t3.small"
}

variable "common_tags" {
  description = "Standard resource tags applied to all AWS resources."
  type        = map(string)
  default = {
    Project     = "HealthCheckOps"
    ManagedBy   = "Terraform"
    Environment = "dev"
  }
}
