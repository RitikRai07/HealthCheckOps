# AWS & Terraform Deployment Guide (Phase 2 Blueprint)

> **Important:** Do **not** run `terraform apply` until you have reviewed the cost estimate and explicitly intend to provision billable AWS EC2 resources.

## 1. Infrastructure Summary (`terraform/`)
The Terraform configuration in `terraform/` provisions:
- **VPC (`10.24.0.0/16`)**, Internet Gateway, Public Subnet (`10.24.1.0/24`), and Route Table.
- **Two Ubuntu 24.04 LTS EC2 Instances:**
  1. `hc-ctrl-01` (`t3.medium`, 25 GB gp3) — Monitoring & Automation Controller (Puppet Server + Nagios Core + Ansible).
  2. `hc-app-01` (`t3.small`, 20 GB gp3) — Managed Application Server (Apache2 + Puppet Agent + NRPE).
- **Security Groups:**
  - `healthcheckops-controller-sg`: Admin SSH (22), Nagios Web UI (80/443), Puppet Server (8140 from VPC).
  - `healthcheckops-managed-sg`: Public Apache HTTP/HTTPS (80/443), Controller-only SSH (22), Controller-only NRPE (5666), Controller-only ICMP, plus optional Admin SSH (22).
- **Automated Ansible Inventory Generation:** Generates `ansible/inventory.ini` from EC2 public/private IP outputs via `terraform/templates/ansible_inventory.tftpl`.

## 2. Prerequisites Before Running Terraform
1. Install **AWS CLI v2** and **Terraform** (see `docs/ENVIRONMENT_READINESS.md`).
2. Configure AWS credentials:
   ```powershell
   aws configure
   # Provide AWS Access Key ID, Secret Access Key, default region (e.g. ap-south-1), output format (json)
   ```
3. Create or verify an EC2 Key Pair in your target region (`ap-south-1`) and download the `.pem` file (`chmod 400 ~/.ssh/healthcheckops-key.pem` in WSL).
4. Create `terraform/terraform.tfvars`:
   ```powershell
   Copy-Item terraform\terraform.tfvars.example terraform\terraform.tfvars
   ```
   Set `admin_cidr` to your workstation's `PUBLIC_IP/32`, `ssh_key_name`, and `ssh_private_key_path`.

## 3. Safe Validation & Planning Commands
```bash
cd terraform
terraform fmt -check
terraform init
terraform validate
terraform plan -out=tfplan
```

## 4. Deployment & Teardown (Only When Ready to Provision)
```bash
# Provision AWS resources (creates billable EC2 instances)
terraform apply tfplan

# Inspect generated Ansible inventory
cat ../ansible/inventory.ini

# Destroy all AWS resources when finished testing to stop billing
terraform destroy
```
