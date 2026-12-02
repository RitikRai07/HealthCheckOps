#!/usr/bin/env bash
# HealthCheckOps — WSL Ubuntu 24.04 DevOps Toolchain Installer
# Run inside WSL Ubuntu ONLY after reviewing and approving system package installs:
#   chmod +x scripts/setup-wsl-devops.sh && ./scripts/setup-wsl-devops.sh

set -euo pipefail

echo "[1/5] Updating apt index and installing prerequisites..."
sudo apt-get update
sudo apt-get install -y curl unzip gnupg software-properties-common lsb-release python3-pip python3-venv openssh-client git

echo "[2/5] Installing HashiCorp Terraform..."
if ! command -v terraform >/dev/null 2>&1; then
  wget -O- https://apt.releases.hashicorp.com/gpg | sudo gpg --dearmor -o /usr/share/keyrings/hashicorp-archive-keyring.gpg
  echo "deb [signed-by=/usr/share/keyrings/hashicorp-archive-keyring.gpg] https://apt.releases.hashicorp.com $(lsb_release -cs) main" | sudo tee /etc/apt/sources.list.d/hashicorp.list
  sudo apt-get update && sudo apt-get install -y terraform
fi

echo "[3/5] Installing AWS CLI v2..."
if ! command -v aws >/dev/null 2>&1; then
  TMP_DIR=$(mktemp -d)
  curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "$TMP_DIR/awscliv2.zip"
  unzip -q "$TMP_DIR/awscliv2.zip" -d "$TMP_DIR"
  sudo "$TMP_DIR/aws/install"
  rm -rf "$TMP_DIR"
fi

echo "[4/5] Installing Ansible..."
if ! command -v ansible >/dev/null 2>&1; then
  sudo apt-get install -y ansible
fi

echo "[5/5] Note on Puppet & Nagios Core:"
echo "  - Puppet Server & Nagios Core are typically installed on the AWS EC2 controller (hc-ctrl-01) during Phase 2."
echo "  - If you also want Puppet Agent locally on WSL for manifest syntax validation:"
echo "    wget https://apt.puppet.com/puppet8-release-noble.deb && sudo dpkg -i puppet8-release-noble.deb && sudo apt-get update && sudo apt-get install -y puppet-agent"
echo ""
echo "Verification:"
git --version
python3 --version
ssh -V
terraform -version | head -n 1
aws --version
ansible --version | head -n 2
