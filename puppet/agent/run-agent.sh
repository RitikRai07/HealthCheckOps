#!/usr/bin/env bash
# Periodic Puppet Agent synchronization loop inside managed-node container
set -u

SERVER_HOST="${PUPPET_SERVER_HOST:-puppet-server}"
CERTNAME="${PUPPET_CERTNAME:-managed-node.healthcheckops.internal}"
INTERVAL="${PUPPET_RUN_INTERVAL_SEC:-120}"

cat >/etc/puppetlabs/puppet/puppet.conf <<EOF
[main]
certname = ${CERTNAME}
server = ${SERVER_HOST}
environment = production
EOF

# Wait for Puppet Server CA endpoint to become ready
echo "[puppet-agent] Waiting for ${SERVER_HOST}:8140..."
for i in $(seq 1 45); do
  if curl -ks "https://${SERVER_HOST}:8140/status/v1/simple" 2>/dev/null | grep -q running; then
    echo "[puppet-agent] Puppet Server is ready."
    break
  fi
  sleep 4
done

while true; do
  if [ -f /etc/healthcheckops/puppet_paused ]; then
    echo "[puppet-agent] /etc/healthcheckops/puppet_paused present — skipping catalog enforcement during controlled test."
  else
    echo "[puppet-agent] Running Puppet catalog sync against ${SERVER_HOST}..."
    /opt/puppetlabs/bin/puppet agent --onetime --no-daemonize --waitforcert 15 --detailed-exitcodes || true
    chmod 0644 /opt/puppetlabs/puppet/public/last_run_summary.yaml 2>/dev/null || true
  fi
  sleep "${INTERVAL}"
done
