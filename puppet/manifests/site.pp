# HealthCheckOps — Main Puppet Site Manifest
# Supports both Docker managed-node containers and AWS EC2 nodes.

node 'hc-ctrl-01', /^hc-ctrl-\d+/ {
  include healthcheck_base
}

node 'managed-node', 'managed-node.healthcheckops.internal', 'hc-app-01', /^hc-(app|web)-\d+/ {
  include healthcheck_base
  include healthcheck_apache
  include healthcheck_monitoring
}

node default {
  include healthcheck_base
}
