# Class: healthcheck_monitoring
# Installs NRPE and configures monitoring commands (container + VM compatible).

class healthcheck_monitoring (
  String $controller_ip = 'nagios',
) {
  require healthcheck_base

  package { ['nagios-nrpe-server', 'monitoring-plugins']:
    ensure => installed,
  }

  file { '/usr/local/lib/nagios/plugins':
    ensure => directory,
    owner  => 'root',
    group  => 'root',
    mode   => '0755',
  }

  file { '/etc/nagios/nrpe.d/healthcheckops.cfg':
    ensure  => file,
    owner   => 'root',
    group   => 'root',
    mode    => '0644',
    content => template('healthcheck_monitoring/nrpe_healthcheckops.cfg.erb'),
    require => Package['nagios-nrpe-server'],
  }

  $is_systemd = ($facts['service_provider'] == 'systemd')
  if $is_systemd {
    service { 'nagios-nrpe-server':
      ensure  => running,
      enable  => true,
      require => Package['nagios-nrpe-server'],
    }
  } else {
    service { 'nagios-nrpe-server':
      ensure   => running,
      provider => 'base',
      start    => '/usr/sbin/service nagios-nrpe-server start',
      stop     => '/usr/sbin/service nagios-nrpe-server stop',
      status   => '/usr/sbin/service nagios-nrpe-server status',
      restart  => '/usr/sbin/service nagios-nrpe-server restart',
      require  => Package['nagios-nrpe-server'],
    }
  }
}
