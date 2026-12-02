# Class: healthcheck_base
# Manages Linux users, restricted Ansible service account, core packages,
# operational directories, and file permissions (container + VM compatible).

class healthcheck_base {
  $base_packages = ['curl', 'python3', 'openssh-server', 'jq']

  package { $base_packages:
    ensure => installed,
  }

  $is_systemd = ($facts['service_provider'] == 'systemd')

  if $is_systemd {
    service { 'ssh':
      ensure => running,
      enable => true,
    }
  } else {
    service { 'ssh':
      ensure   => running,
      provider => 'base',
      start    => '/usr/sbin/service ssh start',
      stop     => '/usr/sbin/service ssh stop',
      status   => '/usr/sbin/service ssh status',
      restart  => '/usr/sbin/service ssh restart',
    }
  }

  group { 'hcops':
    ensure => present,
  }

  user { 'hcops':
    ensure     => present,
    gid        => 'hcops',
    shell      => '/bin/bash',
    managehome => true,
    require    => Group['hcops'],
  }

  user { 'hc-ansible':
    ensure     => present,
    comment    => 'Restricted Ansible Auto-Recovery Service User',
    shell      => '/bin/bash',
    managehome => true,
  }

  file { '/etc/sudoers.d/hc-ansible':
    ensure  => file,
    owner   => 'root',
    group   => 'root',
    mode    => '0440',
    content => @(SUDOERS),
      # Managed by Puppet (healthcheck_base) — Least-privilege recovery permissions
      hc-ansible ALL=(root) NOPASSWD: /usr/sbin/apache2ctl *
      hc-ansible ALL=(root) NOPASSWD: /usr/sbin/service apache2 *
      hc-ansible ALL=(root) NOPASSWD: /usr/bin/systemctl restart apache2
      hc-ansible ALL=(root) NOPASSWD: /usr/bin/systemctl status apache2
      hc-ansible ALL=(root) NOPASSWD: /usr/sbin/service ssh *
      hc-ansible ALL=(root) NOPASSWD: /usr/bin/systemctl restart ssh
      hc-ansible ALL=(root) NOPASSWD: /usr/sbin/sshd -t
      hc-ansible ALL=(root) NOPASSWD: /usr/bin/touch /etc/healthcheckops/puppet_paused
      hc-ansible ALL=(root) NOPASSWD: /usr/bin/rm -f /etc/healthcheckops/puppet_paused
      | SUDOERS
    require => User['hc-ansible'],
  }

  file { '/etc/healthcheckops':
    ensure => directory,
    owner  => 'root',
    group  => 'hcops',
    mode   => '0755',
  }

  file { ['/var/log/healthcheckops', '/opt/healthcheckops']:
    ensure => directory,
    owner  => 'root',
    group  => 'hcops',
    mode   => '0750',
  }
}
