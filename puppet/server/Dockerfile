FROM ubuntu:22.04

ENV DEBIAN_FRONTEND=noninteractive \
    PATH="/opt/puppetlabs/bin:/opt/puppetlabs/server/bin:${PATH}"

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    wget \
    gnupg \
    lsb-release \
    && wget -qO /tmp/puppet8-release-jammy.deb https://apt.puppet.com/puppet8-release-jammy.deb \
    && dpkg -i /tmp/puppet8-release-jammy.deb \
    && rm -f /tmp/puppet8-release-jammy.deb \
    && apt-get update \
    && apt-get install -y --no-install-recommends puppetserver \
    && rm -rf /var/lib/apt/lists/*

# Tune JVM memory for Docker laptop environment
RUN sed -i 's/-Xms2g -Xmx2g/-Xms512m -Xmx1024m/g' /etc/default/puppetserver

# Stage HealthCheckOps Puppet manifests, modules & report processor
COPY manifests /opt/healthcheckops-puppet/manifests
COPY modules /opt/healthcheckops-puppet/modules
COPY reports/healthcheckops_report.rb /opt/puppetlabs/puppet/lib/ruby/vendor_ruby/puppet/reports/healthcheckops_report.rb
COPY server/entrypoint.sh /usr/local/bin/entrypoint.sh

RUN sed -i 's/\r$//' /usr/local/bin/entrypoint.sh && chmod +x /usr/local/bin/entrypoint.sh

EXPOSE 8140
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
