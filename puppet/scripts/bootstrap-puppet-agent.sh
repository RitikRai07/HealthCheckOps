#!/usr/bin/env bash
# Bootstrap Puppet Agent 8 on Ubuntu 24.04 Managed Node (hc-app-01)
set -euo pipefail

CONTROLLER_IP="${1:-10.24.1.10}"
NODE_CERTNAME="${2:-$(hostname -s).internal}"

echo "[1/4] Registering controller hostname..."
if ! grep -q "hc-ctrl-01.internal" /etc/hosts; then
  echo "${CONTROLLER_IP} hc-ctrl-01.internal puppet" | sudo tee -a /etc/hosts >/dev/null
fi

echo "[2/4] Installing puppet-agent..."
wget -qO /tmp/puppet8-release-noble.deb https://apt.puppet.com/puppet8-release-noble.deb
sudo dpkg -i /tmp/puppet8-release-noble.deb
sudo apt-get update
sudo apt-get install -y puppet-agent

echo "[3/4] Writing /etc/puppetlabs/puppet/puppet.conf..."
sudo tee /etc/puppetlabs/puppet/puppet.conf >/dev/null <<EOF
[main]
certname = ${NODE_CERTNAME}
server = hc-ctrl-01.internal
environment = production
runinterval = 5m
EOF

echo "[4/4] Requesting certificate & running initial catalog test..."
sudo systemctl enable --now puppet
sudo /opt/puppetlabs/bin/puppet agent --test --waitforcert 30 || true
echo "If manual signing is preferred, run on controller: sudo /opt/puppetlabs/bin/puppetserver ca sign --certname ${NODE_CERTNAME}"
