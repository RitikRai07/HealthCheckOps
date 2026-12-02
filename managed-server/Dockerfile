FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive \
    PATH="/opt/puppetlabs/bin:${PATH}"

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    wget \
    gnupg \
    lsb-release \
    apache2 \
    openssh-server \
    nagios-nrpe-server \
    monitoring-plugins \
    python3 \
    sudo \
    jq \
    && wget -qO /tmp/puppet8-release-noble.deb https://apt.puppet.com/puppet8-release-noble.deb \
    && dpkg -i /tmp/puppet8-release-noble.deb \
    && rm -f /tmp/puppet8-release-noble.deb \
    && apt-get update \
    && apt-get install -y --no-install-recommends puppet-agent \
    && rm -rf /var/lib/apt/lists/*

# Create operational & restricted Ansible users and directories
RUN groupadd -f hcops \
    && id -u hcops >/dev/null 2>&1 || useradd -m -g hcops -s /bin/bash hcops \
    && id -u hc-ansible >/dev/null 2>&1 || useradd -m -s /bin/bash hc-ansible \
    && mkdir -p /var/run/sshd /etc/healthcheckops /var/log/healthcheckops /opt/healthcheckops /var/www/healthcheckops /usr/local/lib/nagios/plugins \
    && chown -R www-data:www-data /var/www/healthcheckops

# Scoped least-privilege sudoers for Ansible recovery user
RUN printf '%s\n' \
    'hc-ansible ALL=(root) NOPASSWD: /usr/sbin/apache2ctl *' \
    'hc-ansible ALL=(root) NOPASSWD: /usr/sbin/service apache2 *' \
    'hc-ansible ALL=(root) NOPASSWD: /usr/sbin/service ssh *' \
    'hc-ansible ALL=(root) NOPASSWD: /usr/sbin/sshd -t' \
    'hc-ansible ALL=(root) NOPASSWD: /usr/bin/touch /etc/healthcheckops/puppet_paused' \
    'hc-ansible ALL=(root) NOPASSWD: /usr/bin/rm -f /etc/healthcheckops/puppet_paused' \
    > /etc/sudoers.d/hc-ansible \
    && chmod 0440 /etc/sudoers.d/hc-ansible

# Configure Apache sample web application & /healthz endpoint
COPY puppet/modules/healthcheck_apache/files/healthz.json /var/www/healthcheckops/healthz
RUN printf '%s\n' \
    '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>HealthCheckOps Managed Node</title></head>' \
    '<body style="font-family:system-ui;background:#05070B;color:#E2E8F0;display:grid;place-items:center;min-height:100vh;margin:0">' \
    '<div style="background:#0B101B;border:1px solid #1E293B;border-radius:16px;padding:32px;max-width:520px">' \
    '<span style="background:rgba(16,185,129,.15);color:#10B981;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:600">DOCKER MANAGED NODE • APACHE2</span>' \
    '<h1>HealthCheckOps Sample Application</h1>' \
    '<p>Managed by Puppet Agent, monitored by Nagios Core, recovered by Ansible.</p>' \
    '<p>Health Probe: <a href="/healthz" style="color:#10B981">/healthz</a></p>' \
    '</div></body></html>' \
    > /var/www/healthcheckops/index.html \
    && chown -R www-data:www-data /var/www/healthcheckops

RUN printf '%s\n' \
    '<VirtualHost *:80>' \
    '    DocumentRoot /var/www/healthcheckops' \
    '    <Directory /var/www/healthcheckops>' \
    '        Options -Indexes +FollowSymLinks' \
    '        AllowOverride None' \
    '        Require all granted' \
    '    </Directory>' \
    '    <Location /healthz>' \
    '        ForceType application/json' \
    '    </Location>' \
    '</VirtualHost>' \
    > /etc/apache2/sites-available/healthcheckops.conf \
    && a2dissite 000-default \
    && a2ensite healthcheckops \
    && echo "ServerName managed-node" > /etc/apache2/conf-available/servername.conf \
    && a2enconf servername

# Install custom Nagios plugins & NRPE configuration
COPY nagios/plugins/* /usr/local/lib/nagios/plugins/
RUN sed -i 's/\r$//' /usr/local/lib/nagios/plugins/*.py /usr/local/lib/nagios/plugins/*.sh \
    && chmod +x /usr/local/lib/nagios/plugins/* \
    && printf '%s\n' \
    'allowed_hosts=127.0.0.1,::1,nagios' \
    'dont_blame_nrpe=0' \
    'command[check_resources]=/usr/local/lib/nagios/plugins/check_system_resources.py -w 75,80,80 -c 90,92,90' \
    'command[check_puppet]=/usr/local/lib/nagios/plugins/check_puppet_agent.sh -w 2400 -c 5400' \
    'command[check_http_local]=/usr/local/lib/nagios/plugins/check_healthcheckops_http.py -H 127.0.0.1 -u /healthz -w 400 -c 1500' \
    > /etc/nagios/nrpe.d/healthcheckops.cfg

COPY puppet/agent/run-agent.sh /usr/local/bin/run-puppet-agent.sh
COPY managed-server/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/run-puppet-agent.sh /usr/local/bin/entrypoint.sh \
    && chmod +x /usr/local/bin/run-puppet-agent.sh /usr/local/bin/entrypoint.sh

EXPOSE 22 80 5666
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
