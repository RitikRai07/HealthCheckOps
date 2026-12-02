import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Cpu,
  HardDrive,
  Network,
  RefreshCw,
  Server,
  ShieldCheck,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, Skeleton } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { DockerLogo } from "@/components/ui/TechLogos";
import { useDashboardControls } from "@/context/DashboardContext";
import { API_BASE, apiRequest, getStoredToken } from "@/lib/api";
import { formatRelativeTime } from "@/lib/utils";
import type { DashboardOverview } from "@/types";

export default function OverviewPage() {
  const { timeRange, refreshTick, refreshInterval } = useDashboardControls();
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading((prev) => (data ? prev : true));
    apiRequest<DashboardOverview>(`/api/dashboard/overview?time_range=${timeRange}`)
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [timeRange, refreshTick]);

  useEffect(() => {
    if (refreshInterval !== 1000) return;
    const token = getStoredToken();
    if (!token) return;
    const es = new EventSource(
      `${API_BASE}/api/dashboard/stream?time_range=${timeRange}&token=${encodeURIComponent(token)}`
    );
    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data);
        if (parsed.overview) {
          setData(parsed.overview);
          setLoading(false);
        }
      } catch {
        // ignore parse error
      }
    };
    return () => es.close();
  }, [timeRange, refreshInterval]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-80 lg:col-span-2" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  if (!data) return null;
  const { kpis } = data;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-2xl font-bold tracking-tight">Operations Overview</h1>
            <DemoBanner
              variant={
                data.data_mode === "live" || data.data_mode === "mixed"
                  ? "live"
                  : data.runtime_mode === "docker"
                  ? "docker"
                  : "demo"
              }
              label={
                data.has_laptop_host && data.data_mode === "live"
                  ? "LIVE TELEMETRY • LAPTOP HOST + DOCKER"
                  : data.runtime_mode === "docker"
                  ? "LOCAL DOCKER MODE • LIVE CONTAINER TELEMETRY"
                  : data.runtime_mode === "aws"
                  ? "AWS CLOUD MODE • LIVE"
                  : "SIMULATED TELEMETRY • PHASE 1 DEMO MODE"
              }
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {data.simulation_notice}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/dashboard/simulation"
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/30 bg-purple-500/10 px-3 py-1.5 text-xs font-medium text-purple-500 hover:bg-purple-500/20"
          >
            <Zap className="h-3.5 w-3.5" /> Run Failure Simulation
          </Link>
        </div>
      </div>

      {/* Primary Fleet KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card dashed className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="uppercase tracking-wider font-medium">Total Servers</span>
            <Server className="h-4 w-4 text-blue-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold">{kpis.total_servers}</span>
            <span className="text-xs text-emerald-500 font-medium">{kpis.online_servers} online</span>
            <span className="text-xs text-rose-400 font-medium">{kpis.offline_servers} offline</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-400">
            {kpis.degraded_servers} degraded • {kpis.maintenance_servers} maintenance
          </div>
        </Card>

        <Card dashed className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="uppercase tracking-wider font-medium">System Health</span>
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-emerald-500">{kpis.system_health_pct}%</span>
            <span className="text-xs text-slate-400">avg {kpis.avg_uptime_days}d uptime</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${kpis.system_health_pct}%` }} />
          </div>
        </Card>

        <Card dashed className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="uppercase tracking-wider font-medium">Active Incidents</span>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-amber-500">{kpis.active_incidents}</span>
            <span className="text-xs text-slate-400">Nagios monitored</span>
          </div>
          <Link to="/dashboard/incidents" className="mt-2 inline-flex items-center gap-1 text-[11px] text-blue-500 hover:underline">
            View Incident Board <ArrowUpRight className="h-3 w-3" />
          </Link>
        </Card>

        <Card dashed className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="uppercase tracking-wider font-medium">Auto Recoveries</span>
            <RefreshCw className="h-4 w-4 text-purple-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-purple-400">{kpis.successful_recoveries}</span>
            <Badge variant="success">{kpis.recovery_success_rate}% success</Badge>
          </div>
          <Link to="/dashboard/recovery" className="mt-2 inline-flex items-center gap-1 text-[11px] text-blue-500 hover:underline">
            Ansible Playbook Runs <ArrowUpRight className="h-3 w-3" />
          </Link>
        </Card>
      </div>

      {/* Resource & Latency Telemetry Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>CPU Utilization</span>
            <Cpu className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold">{kpis.avg_cpu_pct}%</div>
          <div className="mt-2 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${kpis.avg_cpu_pct}%` }} />
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>RAM Utilization</span>
            <Activity className="h-4 w-4 text-purple-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold">{kpis.avg_ram_pct}%</div>
          <div className="mt-2 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full rounded-full bg-purple-500" style={{ width: `${kpis.avg_ram_pct}%` }} />
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Disk Utilization</span>
            <HardDrive className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold">{kpis.avg_disk_pct}%</div>
          <div className="mt-2 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full rounded-full bg-amber-500" style={{ width: `${kpis.avg_disk_pct}%` }} />
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Network Traffic</span>
            <Network className="h-4 w-4 text-blue-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold">{(kpis.network_in_mbps + kpis.network_out_mbps).toFixed(2)} <span className="text-xs font-normal text-slate-400">Mbps</span></div>
          <div className="mt-1 text-[11px] text-slate-400 font-mono">
            ↓ {kpis.network_in_mbps} Mbps • ↑ {kpis.network_out_mbps} Mbps
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>HTTP Response</span>
            <Clock className="h-4 w-4 text-cyan-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold">{kpis.avg_http_ms}<span className="text-xs font-normal text-slate-400 ml-1">ms</span></div>
          <div className="mt-1 text-[11px] text-emerald-500">Apache /healthz target &lt; 200ms</div>
        </Card>
      </div>

      {/* Heartbeat Strip */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <Activity className="h-4 w-4 text-emerald-500" />
            <span>NAGIOS FLEET HEARTBEAT ({timeRange.toUpperCase()})</span>
            <Badge variant={data.data_mode === "live" ? "success" : "outline"}>
              {(data.data_mode || "simulated").toUpperCase()}
            </Badge>
          </div>
          <span className="text-xs font-mono text-emerald-500">
            {data.heartbeat_ticks.filter((t) => t.ok).length}/{data.heartbeat_ticks.length} intervals OK •{" "}
            {data.data_freshness
              ? `${data.data_freshness.live} live / ${data.data_freshness.stale} stale / ${data.data_freshness.simulated} sim`
              : "DB derived"}
          </span>
        </div>
        <div className="flex items-center gap-1 h-6">
          {data.heartbeat_ticks.map((tick) => (
            <div
              key={tick.tick}
              title={`Interval #${tick.tick + 1}: ${tick.ok ? "OK" : "Recovered Event"}`}
              className={`flex-1 h-full rounded-[3px] transition-opacity hover:opacity-80 ${
                tick.ok ? "bg-emerald-500/80" : "bg-rose-500/85"
              }`}
            />
          ))}
        </div>
      </Card>

      {/* Main Charts Grid */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold">Fleet CPU, RAM &amp; HTTP Latency Overview</h3>
              <p className="text-xs text-slate-400">
                Time range: {timeRange} • {data.data_mode === "live" || data.data_mode === "mixed" ? "Live recorded telemetry stream" : "Simulated multi-node average"}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" />CPU %</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-purple-500" />RAM %</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-blue-500" />Net In</span>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.timeseries}>
                <defs>
                  <linearGradient id="ovCpu" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="ovRam" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} width={35} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0B101B",
                    border: "1px solid rgba(148,163,184,0.2)",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Area type="monotone" dataKey="cpu" name="CPU %" stroke="#10B981" strokeWidth={2} fill="url(#ovCpu)" isAnimationActive={false} />
                <Area type="monotone" dataKey="ram" name="RAM %" stroke="#8B5CF6" strokeWidth={2} fill="url(#ovRam)" isAnimationActive={false} />
                <Area type="monotone" dataKey="network_in" name="Net In (Mbps)" stroke="#3B82F6" strokeWidth={1.8} fill="transparent" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Request Distribution Donut (inspired by NexusHost Image 2) */}
        <Card className="p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold">Apache HTTP Request Distribution</h3>
            <p className="text-xs text-slate-400">
              {data.data_mode === "live" || data.data_mode === "mixed" ? "Apache HTTP status profile across live nodes" : "Simulated status breakdown across web nodes"}
            </p>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.request_distribution}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={3}
                >
                  {data.request_distribution.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0B101B",
                    border: "1px solid rgba(148,163,184,0.2)",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2">
            {data.request_distribution.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-500 dark:text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.name}
                </span>
                <span className="font-mono font-semibold">{item.value}%</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Bottom Split: Recent Alerts & Recent Recovery Activities */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5 min-w-0">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold">Recent Nagios Alerts</h3>
            <Link to="/dashboard/incidents" className="text-xs text-blue-500 hover:underline">
              All incidents
            </Link>
          </div>
          <div className="space-y-3">
            {data.recent_incidents.map((inc) => (
              <div
                key={inc.id}
                className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3 rounded-xl border border-slate-200/70 dark:border-slate-800/70 p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-blue-500">{inc.code}</span>
                    <Badge variant={inc.severity === "CRITICAL" ? "danger" : "warning"}>{inc.severity}</Badge>
                    <span className="font-mono text-xs text-slate-400">{inc.server_hostname}</span>
                  </div>
                  <p className="text-sm font-medium mt-1 truncate">{inc.title}</p>
                </div>
                <div className="text-right shrink-0">
                  <Badge variant={inc.status === "RESOLVED" ? "success" : "warning"}>{inc.status}</Badge>
                  <div className="text-[11px] text-slate-400 mt-1">{formatRelativeTime(inc.detected_at)}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 min-w-0">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold">Recent Ansible Recovery Activities</h3>
            <Link to="/dashboard/recovery" className="text-xs text-blue-500 hover:underline">
              All recovery runs
            </Link>
          </div>
          <div className="space-y-3">
            {data.recent_recoveries.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3 rounded-xl border border-slate-200/70 dark:border-slate-800/70 p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span className="font-mono text-xs font-semibold">{rec.run_id}</span>
                    <span className="font-mono text-xs text-purple-400 truncate">{rec.playbook_name}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 break-words">
                    Host: <span className="font-mono text-slate-300">{rec.server_hostname}</span> • Trigger: {rec.trigger_source}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <Badge variant="success">{rec.status}</Badge>
                  <div className="text-[11px] font-mono text-slate-400 mt-1">
                    {(rec.duration_ms / 1000).toFixed(1)}s • {formatRelativeTime(rec.created_at)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Live Docker Containers Overview */}
      {data.containers && data.containers.length > 0 && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <DockerLogo className="h-5 w-5" />
              <h3 className="text-sm font-semibold">Running Docker Containers ({data.containers.length})</h3>
            </div>
            <Link to="/dashboard/monitoring" className="text-xs text-blue-500 hover:underline">
              Live CPU / Memory &amp; Task Manager
            </Link>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            {data.containers.map((c) => (
              <div
                key={c.name}
                className="rounded-xl border border-slate-200/70 dark:border-slate-800/70 bg-slate-50/70 dark:bg-slate-900/50 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold truncate">{c.name}</span>
                  <Badge variant={c.running ? "success" : "danger"}>{c.running ? "UP" : "STOPPED"}</Badge>
                </div>
                <div className="text-[11px] text-slate-400 mt-1 truncate">{c.image}</div>
                <div className="mt-2 flex items-center justify-between font-mono text-[11px]">
                  <span className="text-emerald-500">CPU {c.cpu_pct}</span>
                  <span className="text-purple-400">{c.mem_usage}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
