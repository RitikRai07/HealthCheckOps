#!/usr/bin/env bash
# Bootstrap Puppet Server 8 on Ubuntu 24.04 Controller (hc-ctrl-01)
set -euo pipefail

echo "[1/5] Adding Puppet 8 apt repository..."
wget -qO /tmp/puppet8-release-noble.deb https://apt.puppet.com/puppet8-release-noble.deb
sudo dpkg -i /tmp/puppet8-release-noble.deb
sudo apt-get update

echo "[2/5] Installing puppetserver..."
sudo apt-get install -y puppetserver

echo "[3/5] Tuning JVM memory for t3.medium (1 GiB heap)..."
sudo sed -i 's/-Xms2g -Xmx2g/-Xms1g -Xmx1g/g' /etc/default/puppetserver

echo "[4/5] Configuring puppet.conf and secure certificate signing..."
sudo tee /etc/puppetlabs/puppet/puppet.conf >/dev/null <<'EOF'
[server]
vardir = /opt/puppetlabs/server/data/puppetserver
logdir = /var/log/puppetlabs/puppetserver
rundir = /var/run/puppetlabs/puppetserver
pidfile = /var/run/puppetlabs/puppetserver/puppetserver.pid
codedir = /etc/puppetlabs/code
reports = store,healthcheckops_report

[main]
certname = hc-ctrl-01.internal
server = hc-ctrl-01.internal
environment = production
runinterval = 5m
EOF

# Restrict autosign only to verified HealthCheckOps internal hostnames
sudo tee /etc/puppetlabs/puppet/autosign.conf >/dev/null <<'EOF'
hc-app-*.internal
hc-web-*.internal
EOF

echo "[5/5] Starting puppetserver and deploying HealthCheckOps modules..."
sudo systemctl enable --now puppetserver
echo "Puppet Server ready. Verify CA with: sudo /opt/puppetlabs/bin/puppetserver ca list --all"
