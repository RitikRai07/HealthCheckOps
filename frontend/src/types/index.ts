export interface User {
  id: number;
  email: string;
  full_name: string;
  role: "admin" | "viewer";
  avatar_color: string;
  created_at: string;
}

export interface ProcessEntry {
  pid: number;
  name: string;
  mem_mb: number;
  cpu_s: number;
  threads: number;
}

export interface ContainerEntry {
  name: string;
  image: string;
  status: string;
  ports: string;
  running: boolean;
  cpu_pct: string;
  mem_usage: string;
  mem_pct: string;
  net_io: string;
  pids: string;
}

export interface ServiceCheck {
  id: number;
  server_id?: number;
  hostname?: string;
  service_name: string;
  plugin_name: string;
  state: "OK" | "WARNING" | "CRITICAL" | "UNKNOWN";
  output: string;
  response_ms: number;
  check_interval_sec: number;
  last_check: string | null;
}

export interface ServerNode {
  id: number;
  hostname: string;
  display_name: string;
  ip_address: string;
  private_ip: string;
  region: string;
  instance_id: string;
  instance_type: string;
  os: string;
  role: string;
  status: "online" | "degraded" | "offline" | "recovering" | "maintenance";
  cpu_pct: number;
  ram_used_gb: number;
  ram_total_gb: number;
  ram_pct: number;
  disk_used_gb: number;
  disk_total_gb: number;
  disk_pct: number;
  disk_details?: string;
  cpu_cores?: number | null;
  host_kind?: "windows_host" | "docker_container" | "ec2";
  speedtest_dl_mbps?: number;
  speedtest_latency_ms?: number;
  link_speed_mbps?: number;
  adapter_name?: string;
  speedtest_updated_at?: string;
  speedtest_source?: string;
  network_in_mbps: number;
  network_out_mbps: number;
  http_response_ms: number;
  uptime_seconds: number;
  load_avg: string;
  apache_status: string;
  ssh_status: string;
  puppet_env: string;
  puppet_last_run: string;
  maintenance_mode: boolean;
  is_simulated: boolean;
  data_source?: "live" | "stale" | "unavailable" | "simulated";
  updated_at: string | null;
  services?: ServiceCheck[];
}

export interface IncidentItem {
  id: number;
  code: string;
  server_id: number | null;
  server_hostname: string;
  service_name: string;
  severity: "CRITICAL" | "WARNING" | "INFO";
  status: "TRIGGERED" | "ACKNOWLEDGED" | "RECOVERING" | "RESOLVED";
  response_mode: string;
  title: string;
  description: string;
  detected_at: string | null;
  resolved_at: string | null;
  mttr_seconds: number | null;
  is_simulated: boolean;
}

export interface RecoveryRun {
  id: number;
  run_id: string;
  incident_id: number | null;
  server_id: number | null;
  server_hostname: string;
  playbook_name: string;
  trigger_source: string;
  status: "RUNNING" | "SUCCESS" | "FAILED" | "PENDING_APPROVAL";
  steps: { step: string; status: string; duration: string }[];
  command_output: string;
  duration_ms: number;
  verified: boolean;
  triggered_by: string;
  created_at: string | null;
  is_simulated: boolean;
}

export interface LogEntry {
  id: number;
  timestamp: string;
  level: "INFO" | "WARN" | "ERROR" | "SUCCESS";
  source: string;
  server_hostname: string;
  message: string;
  details?: string | null;
  is_simulated: boolean;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  severity: "info" | "warning" | "critical" | "success";
  category: string;
  read: boolean;
  created_at: string;
}

export interface DashboardOverview {
  is_simulated: boolean;
  runtime_mode?: "docker" | "demo" | "aws";
  data_mode?: "live" | "mixed" | "stale" | "simulated";
  has_laptop_host?: boolean;
  selected_host_details?: {
    id: number;
    hostname: string;
    display_name: string;
    os: string;
    role: string;
    ram_used_gb: number;
    ram_total_gb: number;
    disk_used_gb: number;
    disk_total_gb: number;
    disk_details: string;
    cpu_cores: number | null;
    per_core: { core: string; user: number; system: number; iowait: number }[];
    host_kind: string;
    speedtest_dl_mbps?: number;
    speedtest_latency_ms?: number;
    link_speed_mbps?: number;
    adapter_name?: string;
    speedtest_updated_at?: string;
    speedtest_source?: string;
    process_count?: number;
    top_processes?: ProcessEntry[];
    uptime_seconds: number;
  } | null;
  containers?: ContainerEntry[];
  data_freshness?: {
    live: number;
    stale: number;
    unavailable: number;
    simulated: number;
  };
  simulation_notice: string;
  time_range: string;
  kpis: {
    total_servers: number;
    online_servers: number;
    degraded_servers: number;
    offline_servers: number;
    maintenance_servers: number;
    system_health_pct: number;
    active_incidents: number;
    successful_recoveries: number;
    recovery_success_rate: number;
    avg_uptime_days: number;
    avg_cpu_pct: number;
    avg_ram_pct: number;
    avg_disk_pct: number;
    avg_http_ms: number;
    network_in_mbps: number;
    network_out_mbps: number;
    unread_notifications: number;
  };
  timeseries: {
    time: string;
    cpu: number;
    ram: number;
    disk: number;
    http_ms: number;
    network_in: number;
    network_out: number;
    req_2xx: number;
    req_4xx: number;
    req_5xx: number;
  }[];
  request_distribution: { name: string; value: number; color: string }[];
  recent_incidents: IncidentItem[];
  recent_recoveries: RecoveryRun[];
  heartbeat_ticks: { tick: number; ok: boolean }[];
}
