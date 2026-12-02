FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
    nagios4 \
    nagios-plugins-contrib \
    nagios-nrpe-plugin \
    apache2 \
    apache2-utils \
    python3 \
    curl \
    procps \
    && rm -rf /var/lib/apt/lists/*

RUN a2enmod cgi rewrite authz_groupfile auth_digest \
    && mkdir -p /usr/local/lib/nagios/plugins /usr/local/lib/nagios/event_handlers /etc/nagios4/conf.d/healthcheckops /var/log/nagios4 \
    && echo "ServerName nagios" > /etc/apache2/conf-available/servername.conf \
    && a2enconf servername

# Redirect root / to /nagios4/ for convenient browser access on http://localhost:8080
RUN printf '%s\n' \
    '<VirtualHost *:80>' \
    '    DocumentRoot /var/www/html' \
    '    RedirectMatch ^/$ /nagios4/' \
    '</VirtualHost>' \
    > /etc/apache2/sites-available/000-default.conf

COPY plugins /usr/local/lib/nagios/plugins
COPY event_handlers /usr/local/lib/nagios/event_handlers
COPY config /opt/healthcheckops-nagios/config
COPY conf/commands.cfg /opt/healthcheckops-nagios/commands.cfg
COPY scripts/sync_nagios_to_backend.py /usr/local/bin/sync_nagios_to_backend.py
COPY entrypoint.sh /usr/local/bin/entrypoint.sh

RUN sed -i 's/\r$//' /usr/local/lib/nagios/plugins/*.py /usr/local/lib/nagios/plugins/*.sh \
    /usr/local/lib/nagios/event_handlers/*.py /usr/local/bin/sync_nagios_to_backend.py /usr/local/bin/entrypoint.sh \
    && chmod +x /usr/local/lib/nagios/plugins/* /usr/local/lib/nagios/event_handlers/* \
    /usr/local/bin/sync_nagios_to_backend.py /usr/local/bin/entrypoint.sh

EXPOSE 80
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
