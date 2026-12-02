# Puppet Server Report Processor: healthcheckops_report.rb
# Install under: /opt/puppetlabs/puppet/lib/ruby/vendor_ruby/puppet/reports/healthcheckops_report.rb
# Enable in /etc/puppetlabs/puppet/puppet.conf [server]: reports = store,healthcheckops_report

require 'puppet'
require 'net/http'
require 'json'
require 'uri'

Puppet::Reports.register_report(:healthcheckops_report) do
  desc 'Send Puppet catalog run reports to HealthCheckOps FastAPI backend'

  def process
    cfg_file = '/etc/puppetlabs/puppet/healthcheckops_webhook.json'
    cfg = File.exist?(cfg_file) ? JSON.parse(File.read(cfg_file)) : {}
    endpoint = ENV['HEALTHCHECKOPS_PUPPET_WEBHOOK'] || cfg['webhook_url'] || 'http://backend:8000/api/integrations/puppet/report'
    agent_key = ENV['HEALTHCHECKOPS_AGENT_KEY'] || cfg['agent_key'] || 'hcops-agent-shared-key'

    changed_count = metrics['resources'] ? metrics['resources']['changed'].to_i : 0
    failed_count  = metrics['resources'] ? metrics['resources']['failed'].to_i : 0
    total_count   = metrics['resources'] ? metrics['resources']['total'].to_i : 0
    drift_events  = logs.select { |l| l.level.to_s == 'notice' && l.message.to_s.include?('changed') }
                        .map { |l| "#{l.source}: #{l.message}" }
    error_msgs    = logs.select { |l| %w[err warning].include?(l.level.to_s) }
                        .map { |l| "#{l.level.to_s.upcase} #{l.source}: #{l.message}" }

    payload = {
      hostname: host,
      environment: environment.to_s,
      status: status.to_s,
      changed_resources: changed_count,
      failed_resources: failed_count,
      total_resources: total_count,
      config_version: configuration_version.to_s,
      drift_details: drift_events,
      errors: error_msgs,
      reported_at: Time.now.utc.iso8601
    }

    uri = URI.parse(endpoint)
    http = Net::HTTP.new(uri.host, uri.port)
    http.open_timeout = 5
    http.read_timeout = 5
    req = Net::HTTP::Post.new(uri.request_uri, {
      'Content-Type' => 'application/json',
      'X-HealthCheckOps-Agent-Key' => agent_key
    })
    req.body = payload.to_json
    http.request(req)
  rescue StandardError => e
    Puppet.warning("HealthCheckOps report processor failed: #{e.message}")
  end
end
