# Class: healthcheck_apache
# Automatically installs and configures Apache2, deploys the HealthCheckOps
# sample web application + /healthz probe, and coordinates with controlled
# failure tests via /etc/healthcheckops/puppet_paused.

class healthcheck_apache (
  String $app_root = '/var/www/healthcheckops',
  Integer $http_port = 80,
) {
  require healthcheck_base

  package { 'apache2':
    ensure => installed,
  }

  file { $app_root:
    ensure => directory,
    owner  => 'www-data',
    group  => 'www-data',
    mode   => '0755',
  }

  file { "${app_root}/index.html":
    ensure  => file,
    owner   => 'www-data',
    group   => 'www-data',
    mode    => '0644',
    content => template('healthcheck_apache/index.html.erb'),
    require => File[$app_root],
  }

  file { "${app_root}/healthz":
    ensure  => file,
    owner   => 'www-data',
    group   => 'www-data',
    mode    => '0644',
    source  => 'puppet:///modules/healthcheck_apache/healthz.json',
    require => File[$app_root],
  }

  file { '/etc/apache2/sites-available/healthcheckops.conf':
    ensure  => file,
    owner   => 'root',
    group   => 'root',
    mode    => '0644',
    content => template('healthcheck_apache/vhost.conf.erb'),
    require => Package['apache2'],
  }

  file { '/etc/apache2/sites-enabled/000-default.conf':
    ensure  => absent,
    require => Package['apache2'],
  }

  file { '/etc/apache2/sites-enabled/healthcheckops.conf':
    ensure  => link,
    target  => '/etc/apache2/sites-available/healthcheckops.conf',
    require => File['/etc/apache2/sites-available/healthcheckops.conf'],
  }

  $test_paused = find_file('/etc/healthcheckops/puppet_paused')
  $is_systemd = ($facts['service_provider'] == 'systemd')

  if $test_paused {
    notify { 'healthcheck_apache_paused':
      message => 'Puppet Apache enforcement paused during controlled failure test.',
    }
  } else {
    if $is_systemd {
      service { 'apache2':
        ensure     => running,
        enable     => true,
        hasrestart => true,
        hasstatus  => true,
        require    => [Package['apache2'], File['/etc/apache2/sites-enabled/healthcheckops.conf']],
      }
    } else {
      service { 'apache2':
        ensure   => running,
        provider => 'base',
        start    => '/usr/sbin/service apache2 start',
        stop     => '/usr/sbin/service apache2 stop',
        status   => '/usr/sbin/service apache2 status',
        restart  => '/usr/sbin/service apache2 restart',
        require  => [Package['apache2'], File['/etc/apache2/sites-enabled/healthcheckops.conf']],
      }
    }
  }
}
