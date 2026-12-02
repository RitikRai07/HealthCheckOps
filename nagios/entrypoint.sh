#!/usr/bin/env bash
set -euo pipefail

NAGIOS_USER="${NAGIOS_WEB_USER:-nagiosadmin}"
NAGIOS_PASS="${NAGIOS_WEB_PASSWORD:-HealthCheckOps@2026}"

mkdir -p /etc/nagios4/conf.d/healthcheckops /var/log/nagios4/rw /var/lib/nagios4/spool/checkresults
usermod -aG nagios www-data || true
chown -R nagios:nagios /var/log/nagios4 /var/lib/nagios4
chmod 0755 /var/lib/nagios4 /var/log/nagios4

# Configure Nagios Web UI basic auth credentials from environment variables
htpasswd -cb /etc/nagios4/htdigest.users "${NAGIOS_USER}" "${NAGIOS_PASS}" >/dev/null 2>&1 || true
if [ -f /etc/nagios4/cgi.cfg ]; then
  sed -i "s/^authorized_for_system_information=.*/authorized_for_system_information=${NAGIOS_USER}/" /etc/nagios4/cgi.cfg
  sed -i "s/^authorized_for_configuration_information=.*/authorized_for_configuration_information=${NAGIOS_USER}/" /etc/nagios4/cgi.cfg
  sed -i "s/^authorized_for_system_commands=.*/authorized_for_system_commands=${NAGIOS_USER}/" /etc/nagios4/cgi.cfg
  sed -i "s/^authorized_for_all_services=.*/authorized_for_all_services=${NAGIOS_USER}/" /etc/nagios4/cgi.cfg
  sed -i "s/^authorized_for_all_hosts=.*/authorized_for_all_hosts=${NAGIOS_USER}/" /etc/nagios4/cgi.cfg
  sed -i "s/^#\?default_user_name=.*/default_user_name=${NAGIOS_USER}/" /etc/nagios4/cgi.cfg
  sed -i "s/^use_authentication=.*/use_authentication=0/" /etc/nagios4/cgi.cfg
fi

# Install HealthCheckOps commands and managed-node host/service configs
cp -f /opt/healthcheckops-nagios/commands.cfg /etc/nagios4/conf.d/healthcheckops/commands.cfg
cp -f /opt/healthcheckops-nagios/config/managed-node.cfg /etc/nagios4/conf.d/healthcheckops/managed-node.cfg

# Enable event handlers and 10s interval_length for responsive container checks
sed -i 's/^enable_event_handlers=.*/enable_event_handlers=1/' /etc/nagios4/nagios.cfg
sed -i 's/^interval_length=.*/interval_length=10/' /etc/nagios4/nagios.cfg
# Disable default localhost sample host (nagios4 already includes cfg_dir=/etc/nagios4/conf.d recursively)
sed -i 's|^cfg_file=/etc/nagios4/objects/localhost.cfg|#cfg_file=/etc/nagios4/objects/localhost.cfg|' /etc/nagios4/nagios.cfg

# Export backend webhook env for Nagios child event_handler processes
cat >/etc/profile.d/healthcheckops.sh <<EOF
export HEALTHCHECKOPS_NAGIOS_INGEST_URL="${HEALTHCHECKOPS_NAGIOS_INGEST_URL:-http://backend:8000/api/integrations/nagios/ingest}"
export HEALTHCHECKOPS_AGENT_KEY="${HEALTHCHECKOPS_AGENT_KEY:-hcops-agent-shared-key}"
EOF

# Remove default localhost ping check issues inside minimal containers if check_ping lacks cap_net_raw
if [ -f /etc/nagios4/conf.d/localhost_nagios2.cfg ]; then
  mv -f /etc/nagios4/conf.d/localhost_nagios2.cfg /etc/nagios4/conf.d/localhost_nagios2.cfg.disabled
fi

# Allow Nagios4 CGI Web UI via Docker Desktop port forward on localhost:8080
if [ -f /etc/apache2/conf-available/nagios4-cgi.conf ]; then
  sed -i 's/Require local/Require all granted/g' /etc/apache2/conf-available/nagios4-cgi.conf
  sed -i 's/Require ip .*/Require all granted/g' /etc/apache2/conf-available/nagios4-cgi.conf
fi

echo "[nagios] Validating Nagios Core configuration..."
/usr/sbin/nagios4 -v /etc/nagios4/nagios.cfg

service apache2 start
/usr/local/bin/sync_nagios_to_backend.py >/var/log/nagios4/backend-sync.log 2>&1 &

echo "[nagios] Starting Nagios Core 4 daemon..."
exec /usr/sbin/nagios4 /etc/nagios4/nagios.cfg
