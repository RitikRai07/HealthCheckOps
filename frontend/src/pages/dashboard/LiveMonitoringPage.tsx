import { useEffect, useState } from "react";
import { Activity, Cpu, Gauge, HardDrive, Laptop, MemoryStick, Network, Server } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { RadialGauge } from "@/components/ui/RadialGauge";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { DockerLogo } from "@/components/ui/TechLogos";
import { useDashboardControls } from "@/context/DashboardContext";
import { API_BASE, apiRequest, getStoredToken } from "@/lib/api";
import { formatUptime } from "@/lib/utils";
import type { DashboardOverview, ServerNode } from "@/types";

export default function LiveMonitoringPage() {
  const { timeRange, refreshTick, refreshInterval } = useDashboardControls();
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [servers, setServers] = useState<ServerNode[]>([]);
  const [selectedHostId, setSelectedHostId] = useState<number | "all" | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);

  const applyHostAutoSelection = (list: ServerNode[]) => {
    setSelectedHostId((prev) => {
      if (prev !== null) return prev;
      const laptop = list.find((s) => s.region === "local-windows");
      if (laptop) return laptop.id;
      return list.length === 1 ? list[0].id : "all";
    });
  };

  // Fallback / initial fetch & manual/non-1s intervals
  useEffect(() => {
    if (refreshInterval === 1000 && streamConnected && selectedHostId !== null) return;
    apiRequest<{ servers: ServerNode[] }>("/api/servers")
      .then((res) => {
        setServers(res.servers);
        applyHostAutoSelection(res.servers);
      })
      .catch(() => {});
  }, [refreshTick, refreshInterval, streamConnected, selectedHostId]);

  const effectiveHostId = selectedHostId ?? "all";

  useEffect(() => {
    if (refreshInterval === 1000 && streamConnected) return;
    const query =
      effectiveHostId === "all"
        ? `/api/dashboard/overview?time_range=${timeRange}`
        : `/api/dashboard/overview?time_range=${timeRange}&server_id=${effectiveHostId}`;
    apiRequest<DashboardOverview>(query)
      .then(setOverview)
      .catch(() => {});
  }, [timeRange, refreshTick, effectiveHostId, refreshInterval, streamConnected]);

  // Continuous zero-lag 1s SSE live telemetry push
  useEffect(() => {
    if (refreshInterval !== 1000) {
      setStreamConnected(false);
      return;
    }
    const token = getStoredToken();
    if (!token) return;

    const hostParam = selectedHostId !== null && selectedHostId !== "all" ? `&server_id=${selectedHostId}` : "";
    const es = new EventSource(
      `${API_BASE}/api/dashboard/stream?time_range=${timeRange}${hostParam}&token=${encodeURIComponent(token)}`
    );
    es.onopen = () => setStreamConnected(true);
    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as { overview?: DashboardOverview; servers?: ServerNode[] };
        if (parsed.servers) {
          setServers(parsed.servers);
          applyHostAutoSelection(parsed.servers);
        }
        if (parsed.overview) {
          setOverview(parsed.overview);
        }
        setStreamConnected(true);
      } catch {
        // ignore parse error
      }
    };
    es.onerror = () => {
      setStreamConnected(false);
    };
    return () => {
      es.close();
      setStreamConnected(false);
    };
  }, [timeRange, selectedHostId, refreshInterval]);

  const activeHost =
    effectiveHostId === "all" ? null : servers.find((s) => s.id === effectiveHostId) || null;
  const hostDetails = overview?.selected_host_details;

  const cpuVal = activeHost ? activeHost.cpu_pct : overview?.kpis.avg_cpu_pct ?? 0;
  const ramVal = activeHost ? activeHost.ram_pct : overview?.kpis.avg_ram_pct ?? 0;
  const diskVal = activeHost ? activeHost.disk_pct : overview?.kpis.avg_disk_pct ?? 0;
  const httpVal = activeHost ? activeHost.http_response_ms : overview?.kpis.avg_http_ms ?? 0;
  const netIn = activeHost ? activeHost.network_in_mbps : overview?.kpis.network_in_mbps ?? 0;
  const netOut = activeHost ? activeHost.network_out_mbps : overview?.kpis.network_out_mbps ?? 0;

  const ramUsedGb = activeHost
    ? activeHost.ram_used_gb
    : hostDetails?.ram_used_gb ?? Number(servers.reduce((acc, s) => acc + s.ram_used_gb, 0).toFixed(2));
  const ramTotalGb = activeHost
    ? activeHost.ram_total_gb
    : hostDetails?.ram_total_gb ?? Number(servers.reduce((acc, s) => acc + s.ram_total_gb, 0).toFixed(2));
  const diskUsedGb = activeHost
    ? activeHost.disk_used_gb
    : hostDetails?.disk_used_gb ?? Number(servers.reduce((acc, s) => acc + s.disk_used_gb, 0).toFixed(2));
  const diskTotalGb = activeHost
    ? activeHost.disk_total_gb
    : hostDetails?.disk_total_gb ?? Number(servers.reduce((acc, s) => acc + s.disk_total_gb, 0).toFixed(2));
  const diskDetails = activeHost?.disk_details || hostDetails?.disk_details || "";
  const cpuCores = activeHost?.cpu_cores || hostDetails?.cpu_cores || 12;

  const speedDlMbps = activeHost?.speedtest_dl_mbps ?? hostDetails?.speedtest_dl_mbps ?? 0;
  const speedLatMs = activeHost?.speedtest_latency_ms ?? hostDetails?.speedtest_latency_ms ?? 0;
  const linkSpeedMbps = activeHost?.link_speed_mbps ?? hostDetails?.link_speed_mbps ?? 0;
  const adapterName = activeHost?.adapter_name || hostDetails?.adapter_name || "";
  const speedUpdatedAt = activeHost?.speedtest_updated_at || hostDetails?.speedtest_updated_at || "";

  const isLive = overview?.data_mode === "live" || overview?.data_mode === "mixed";
  const coreCount = Math.min(16, Math.max(4, cpuCores));
  const coreData =
    hostDetails?.per_core && hostDetails.per_core.length > 0
      ? hostDetails.per_core
      : Array.from({ length: coreCount }).map((_, i) => ({
          core: `CPU #${i + 1}`,
          user: Number((cpuVal * 0.68).toFixed(1)),
          system: Number((cpuVal * 0.27).toFixed(1)),
          iowait: Number((cpuVal * 0.05).toFixed(1)),
        }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-2xl font-bold">Live Monitoring Telemetry</h1>
            <DemoBanner
              variant={isLive ? "live" : "demo"}
              label={
                isLive
                  ? streamConnected
                    ? "REAL-TIME 1s SSE STREAM • ZERO LAG"
                    : `LIVE HARDWARE STREAM • ${refreshInterval ? `AUTO ${refreshInterval / 1000}s` : "MANUAL"}`
                  : "SIMULATED LIVE STREAM"
              }
            />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Continuous 1-second physical laptop CPU, RAM, ROM/Disk &amp; NIC traffic + 10-second live network speed test.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {servers.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedHostId(s.id)}
              className={`inline-flex items-center gap-1.5 h-9 rounded-xl border px-3 text-xs font-medium transition cursor-pointer ${
                effectiveHostId === s.id
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-500"
                  : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-300 hover:border-blue-500/40"
              }`}
            >
              {s.region === "local-windows" ? (
                <Laptop className="h-3.5 w-3.5" />
              ) : (
                <Server className="h-3.5 w-3.5" />
              )}
              <span>{s.region === "local-windows" ? `${s.hostname} (Laptop)` : s.hostname}</span>
            </button>
          ))}
          <button
            onClick={() => setSelectedHostId("all")}
            className={`inline-flex items-center gap-1.5 h-9 rounded-xl border px-3 text-xs font-medium transition cursor-pointer ${
              effectiveHostId === "all"
                ? "border-blue-500/50 bg-blue-500/15 text-blue-500"
                : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-300 hover:border-blue-500/40"
            }`}
          >
            All Fleet
          </button>
        </div>
      </div>

      {/* 6 Radial Gauges */}
      <Card className="p-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6">
          <RadialGauge value={overview?.kpis.system_health_pct ?? 100} label="Health Score" color="#10B981" />
          <RadialGauge value={cpuVal} label="CPU Load" color={cpuVal > 70 ? "#F59E0B" : "#3B82F6"} />
          <RadialGauge value={ramVal} label="Memory Used (RAM)" color="#8B5CF6" />
          <RadialGauge value={diskVal} label="Disk / ROM Used" color="#06B6D4" />
          <RadialGauge value={httpVal} max={500} unit="ms" label="HTTP RTT" color="#F59E0B" />
          <RadialGauge
            value={speedDlMbps > 0 ? speedDlMbps : netIn}
            max={Math.max(25, Math.ceil((speedDlMbps > 0 ? speedDlMbps : netIn) * 1.5))}
            unit="Mbps"
            label={speedDlMbps > 0 ? "Net Speed (10s)" : "Net Inbound"}
            color="#10B981"
          />
        </div>

        {/* Exact Hardware Specs + 10s Network Speed Strip */}
        <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-slate-800/80 grid gap-3 sm:grid-cols-2 xl:grid-cols-5 text-xs">
          <div className="rounded-xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-slate-400 text-[11px] uppercase tracking-wider">
              <Laptop className="h-3.5 w-3.5 text-blue-500" /> Active Target
            </div>
            <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-white truncate">
              {activeHost ? `${activeHost.hostname} • ${activeHost.os}` : `All Fleet (${servers.length} nodes)`}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {activeHost ? `Uptime: ${formatUptime(activeHost.uptime_seconds)} • ${cpuCores} Cores` : `Aggregated across ${servers.length} nodes`}
            </div>
          </div>

          <div className="rounded-xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-slate-400 text-[11px] uppercase tracking-wider">
              <MemoryStick className="h-3.5 w-3.5 text-purple-500" /> Physical RAM
            </div>
            <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
              {ramUsedGb} / {ramTotalGb} GB ({ramVal}%)
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Free: {Math.max(0, Number((ramTotalGb - ramUsedGb).toFixed(2)))} GB available
            </div>
          </div>

          <div className="rounded-xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-slate-400 text-[11px] uppercase tracking-wider">
              <HardDrive className="h-3.5 w-3.5 text-cyan-500" /> ROM / Disk Storage
            </div>
            <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
              {diskUsedGb} / {diskTotalGb} GB ({diskVal}%)
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate" title={diskDetails}>
              {diskDetails || `Free: ${Math.max(0, Number((diskTotalGb - diskUsedGb).toFixed(1)))} GB`}
            </div>
          </div>

          <div className="rounded-xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-slate-400 text-[11px] uppercase tracking-wider">
              <Network className="h-3.5 w-3.5 text-emerald-500" /> Live NIC Traffic (1s)
            </div>
            <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
              ↓ {netIn} Mbps &nbsp;/&nbsp; ↑ {netOut} Mbps
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
              {adapterName ? `${adapterName} (${linkSpeedMbps} Mbps link)` : `HTTP Probe RTT: ${httpVal} ms`}
            </div>
          </div>

          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-emerald-500 text-[11px] uppercase tracking-wider font-semibold">
              <Gauge className="h-3.5 w-3.5" /> Network Speed (10s Test)
            </div>
            <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
              {speedDlMbps > 0 ? `${speedDlMbps} Mbps` : "Measuring..."}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {speedUpdatedAt ? `Checked ${speedUpdatedAt} • ${speedLatMs}ms` : "Auto-runs every 10s"}
            </div>
          </div>
        </div>
      </Card>

      {/* Memory Breakdown & Network Streams */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Network className="h-4 w-4 text-blue-500" />
              <h3 className="text-sm font-semibold">Live Network Inbound vs Outbound (Mbps)</h3>
            </div>
            <span className="text-xs font-mono text-emerald-500">
              {streamConnected ? "1s Real-Time" : timeRange}
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overview?.timeseries || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} width={40} />
                <Tooltip contentStyle={{ backgroundColor: "#0B101B", border: "1px solid #334155", borderRadius: "10px", fontSize: "12px" }} />
                <Area type="monotone" dataKey="network_in" name="Inbound Mbps" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.2} isAnimationActive={false} />
                <Area type="monotone" dataKey="network_out" name="Outbound Mbps" stroke="#10B981" fill="#10B981" fillOpacity={0.18} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-semibold">Live CPU, RAM &amp; Disk Utilization (%)</h3>
            </div>
            <span className="text-xs font-mono text-emerald-500">Live 1s Stream</span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overview?.timeseries || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} width={36} domain={[0, 100]} />
                <Tooltip contentStyle={{ backgroundColor: "#0B101B", border: "1px solid #334155", borderRadius: "10px", fontSize: "12px" }} />
                <Area type="monotone" dataKey="cpu" name="CPU %" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.2} isAnimationActive={false} />
                <Area type="monotone" dataKey="ram" name="RAM %" stroke="#8B5CF6" fill="#8B5CF6" fillOpacity={0.18} isAnimationActive={false} />
                <Area type="monotone" dataKey="disk" name="ROM/Disk %" stroke="#06B6D4" fill="#06B6D4" fillOpacity={0.12} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Stacked Per-Core CPU Chart */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-purple-500" />
            <h3 className="text-sm font-semibold">
              Logical Core CPU Utilization ({coreCount} Cores — Aggregate {cpuVal}%)
            </h3>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-cyan-400" />User</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-purple-400" />System</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-amber-400" />IO Wait</span>
          </div>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={coreData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis dataKey="core" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} width={35} domain={[0, 100]} />
              <Tooltip contentStyle={{ backgroundColor: "#0B101B", border: "1px solid #334155", borderRadius: "10px", fontSize: "12px" }} />
              <Bar dataKey="user" stackId="a" fill="#22D3EE" name="User %" isAnimationActive={false} />
              <Bar dataKey="system" stackId="a" fill="#A78BFA" name="System %" isAnimationActive={false} />
              <Bar dataKey="iowait" stackId="a" fill="#FBBF24" name="IO Wait %" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Running Docker Containers + Windows Task Manager Live Processes */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-7 overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <DockerLogo className="h-5 w-5" />
              <h3 className="text-sm font-semibold">Running Docker Containers ({overview?.containers?.length || 0})</h3>
            </div>
            <span className="text-[11px] font-mono text-emerald-500">
              {overview?.containers?.filter((c) => c.running).length || 0} active
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Container</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">CPU</th>
                  <th className="py-2 pr-3">Memory</th>
                  <th className="py-2 pr-3">Net I/O</th>
                  <th className="py-2">Ports</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60 font-mono">
                {(overview?.containers || []).map((c) => (
                  <tr key={c.name}>
                    <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-slate-100">
                      <div>{c.name}</div>
                      <div className="text-[10px] font-normal text-slate-400">{c.image}</div>
                    </td>
                    <td className="py-2 pr-3">
                      <Badge variant={c.running ? "success" : "danger"}>{c.running ? "UP" : "STOPPED"}</Badge>
                    </td>
                    <td className="py-2 pr-3 text-emerald-500">{c.cpu_pct}</td>
                    <td className="py-2 pr-3">{c.mem_usage}</td>
                    <td className="py-2 pr-3 text-slate-400">{c.net_io}</td>
                    <td className="py-2 text-[10px] text-slate-400 max-w-[160px] truncate" title={c.ports}>{c.ports || "-"}</td>
                  </tr>
                ))}
                {(!overview?.containers || overview.containers.length === 0) && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400 font-sans">
                      Waiting for Docker container metrics from host collector...
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-5 lg:col-span-5 overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Laptop className="h-4 w-4 text-blue-500" />
              <h3 className="text-sm font-semibold">Task Manager — Top Processes</h3>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {hostDetails?.process_count ? `${hostDetails.process_count} running` : "Windows Host"}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Process</th>
                  <th className="py-2 pr-3">PID</th>
                  <th className="py-2 pr-3">Threads</th>
                  <th className="py-2 pr-3">CPU (s)</th>
                  <th className="py-2 text-right">RAM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60 font-mono">
                {(hostDetails?.top_processes || []).map((p) => (
                  <tr key={p.pid}>
                    <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-slate-100">{p.name}</td>
                    <td className="py-2 pr-3 text-slate-400">{p.pid}</td>
                    <td className="py-2 pr-3 text-slate-400">{p.threads}</td>
                    <td className="py-2 pr-3 text-blue-400">{p.cpu_s}s</td>
                    <td className="py-2 text-right text-purple-400">{p.mem_mb} MB</td>
                  </tr>
                ))}
                {(!hostDetails?.top_processes || hostDetails.top_processes.length === 0) && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400 font-sans">
                      Select {servers.find((s) => s.region === "local-windows")?.hostname || "Windows Laptop"} to inspect Task Manager processes.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
