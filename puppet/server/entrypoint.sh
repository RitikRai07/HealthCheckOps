#!/usr/bin/env bash
set -euo pipefail

PROD_DIR="/etc/puppetlabs/code/environments/production"
mkdir -p "${PROD_DIR}/manifests" "${PROD_DIR}/modules" /var/log/puppetlabs/puppetserver /var/run/puppetlabs/puppetserver

# Sync project manifests and modules into persistent puppet_code volume
cp -rf /opt/healthcheckops-puppet/manifests/* "${PROD_DIR}/manifests/"
cp -rf /opt/healthcheckops-puppet/modules/* "${PROD_DIR}/modules/"
chown -R puppet:puppet /etc/puppetlabs/code /var/log/puppetlabs/puppetserver /var/run/puppetlabs/puppetserver

cat >/etc/puppetlabs/puppet/puppet.conf <<'EOF'
[server]
vardir = /opt/puppetlabs/server/data/puppetserver
logdir = /var/log/puppetlabs/puppetserver
rundir = /var/run/puppetlabs/puppetserver
pidfile = /var/run/puppetlabs/puppetserver/puppetserver.pid
codedir = /etc/puppetlabs/code
reports = store,healthcheckops_report

[main]
certname = puppet-server
server = puppet-server
dns_alt_names = puppet,puppet-server,puppet-server.healthcheckops.internal
environment = production
EOF

cat >/etc/puppetlabs/puppet/autosign.conf <<'EOF'
*.healthcheckops.internal
managed-node
EOF

cat >/etc/puppetlabs/puppet/healthcheckops_webhook.json <<EOF
{"webhook_url":"${HEALTHCHECKOPS_PUPPET_WEBHOOK:-http://backend:8000/api/integrations/puppet/report}","agent_key":"${HEALTHCHECKOPS_AGENT_KEY:-hcops-agent-shared-key}"}
EOF

if [ ! -f /etc/puppetlabs/puppet/ssl/certs/ca.pem ]; then
  echo "[puppet-server] Initializing Puppet CA..."
  /opt/puppetlabs/bin/puppetserver ca setup
fi

echo "[puppet-server] Validating Puppet manifests..."
/opt/puppetlabs/bin/puppet parser validate "${PROD_DIR}/manifests/site.pp"

echo "[puppet-server] Starting Puppet Server foreground process..."
exec /opt/puppetlabs/bin/puppetserver foreground
