import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Layers, Play, RefreshCw, ShieldCheck, Terminal, Wrench } from "lucide-react";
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
import { Card, Skeleton } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { RadialGauge } from "@/components/ui/RadialGauge";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { apiRequest } from "@/lib/api";
import { formatRelativeTime, formatUptime } from "@/lib/utils";
import type { ServerNode } from "@/types";

interface ServerDetailResponse {
  server: ServerNode;
  telemetry: { time: string; cpu: number; ram: number; http_ms: number; net_in: number; net_out: number }[];
  cpu_cores: { core: string; user: number; system: number; iowait: number }[];
  logs: { id: number; timestamp: string; level: string; source: string; message: string }[];
}

export default function ServerDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const [detail, setDetail] = useState<ServerDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadDetail = () => {
    apiRequest<ServerDetailResponse>(`/api/servers/${id}`)
      .then(setDetail)
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDetail();
  }, [id]);

  const handleAction = async (action: string) => {
    if (!detail) return;
    setBusyAction(action);
    try {
      const res = await apiRequest<{ message: string }>(`/api/servers/${detail.server.id}/action`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      toast("Action completed", { description: res.message, type: "success" });
      loadDetail();
    } catch (err) {
      toast("Action failed", { description: err instanceof Error ? err.message : "", type: "error" });
    } finally {
      setBusyAction(null);
    }
  };

  const handleMaintenance = async () => {
    if (!detail) return;
    try {
      await apiRequest(`/api/servers/${detail.server.id}/maintenance`, {
        method: "POST",
        body: JSON.stringify({ enabled: !detail.server.maintenance_mode, reason: "Server detail toggle" }),
      });
      toast("Maintenance mode updated", { type: "info" });
      loadDetail();
    } catch (err) {
      toast("Failed", { description: err instanceof Error ? err.message : "", type: "error" });
    }
  };

  if (loading || !detail) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const { server } = detail;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link to="/dashboard/servers" className="inline-flex items-center gap-1.5 text-xs text-blue-500 hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Servers
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold font-mono">{server.hostname}</h1>
            <Badge variant={server.status === "online" ? "success" : server.status === "maintenance" ? "purple" : "warning"}>
              {server.status.toUpperCase()}
            </Badge>
            <DemoBanner
              variant={server.is_simulated ? "demo" : "live"}
              label={server.is_simulated ? "SIMULATED HOST" : "LIVE HOST TELEMETRY"}
            />
          </div>
          <p className="text-xs text-slate-400">
            {server.display_name} • {server.ip_address} (Private {server.private_ip}) • {server.os} • Instance {server.instance_id}
          </p>
        </div>

        {user?.role === "admin" && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => handleAction("restart_apache")} disabled={!!busyAction}>
              <RefreshCw className="h-3.5 w-3.5" /> Restart Apache
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleAction("puppet_run")} disabled={!!busyAction}>
              <Layers className="h-3.5 w-3.5" /> Run Puppet
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleAction("health_check")} disabled={!!busyAction}>
              <Play className="h-3.5 w-3.5" /> Nagios Probe
            </Button>
            <Button size="sm" variant="outline" onClick={handleMaintenance}>
              <Wrench className="h-3.5 w-3.5" /> {server.maintenance_mode ? "Disable Maint." : "Maintenance"}
            </Button>
          </div>
        )}
      </div>

      {/* Host Metadata + Gauges */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-4 space-y-3 text-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Host Specifications</div>
          <div className="grid grid-cols-2 gap-y-2.5">
            <span className="text-slate-400">Role</span><span className="font-medium">{server.role}</span>
            <span className="text-slate-400">Instance Type</span><span className="font-mono">{server.instance_type}</span>
            <span className="text-slate-400">Uptime</span><span className="font-mono text-emerald-500">{formatUptime(server.uptime_seconds)}</span>
            <span className="text-slate-400">Load Avg</span><span className="font-mono">{server.load_avg}</span>
            <span className="text-slate-400">Puppet Env</span><span className="font-mono">{server.puppet_env} ({server.puppet_last_run})</span>
            <span className="text-slate-400">Apache2 / SSH</span>
            <span className="font-mono">{server.apache_status} / {server.ssh_status}</span>
          </div>
        </Card>

        <Card className="p-5 lg:col-span-8 flex flex-wrap items-center justify-around gap-4">
          <RadialGauge value={server.cpu_pct} label="CPU Usage" color="#10B981" size={112} sublabel={server.instance_type} />
          <RadialGauge value={server.ram_pct} label="Memory" color="#8B5CF6" size={112} sublabel={`${server.ram_used_gb}/${server.ram_total_gb} GB`} />
          <RadialGauge value={server.disk_pct} label="Disk /" color="#3B82F6" size={112} sublabel={`${server.disk_used_gb}/${server.disk_total_gb} GB`} />
          <RadialGauge value={server.http_response_ms} max={500} unit="ms" label="HTTP RTT" color="#F59E0B" size={112} sublabel="/healthz" />
        </Card>
      </div>

      {/* Telemetry & Per-Core CPU */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="text-sm font-semibold mb-1">CPU &amp; Memory Trend</h3>
          <p className="text-xs text-slate-400 mb-4">Rolling 60-minute metric window</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={detail.telemetry}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} width={35} />
                <Tooltip contentStyle={{ backgroundColor: "#0B101B", border: "1px solid #334155", borderRadius: "10px", fontSize: "12px" }} />
                <Area type="monotone" dataKey="cpu" name="CPU %" stroke="#10B981" fill="#10B981" fillOpacity={0.18} />
                <Area type="monotone" dataKey="ram" name="RAM %" stroke="#8B5CF6" fill="#8B5CF6" fillOpacity={0.15} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-semibold mb-1">Per-Core CPU Breakdown</h3>
          <p className="text-xs text-slate-400 mb-4">User / System / IOWait distribution</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={detail.cpu_cores}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="core" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} width={35} />
                <Tooltip contentStyle={{ backgroundColor: "#0B101B", border: "1px solid #334155", borderRadius: "10px", fontSize: "12px" }} />
                <Bar dataKey="user" stackId="a" fill="#3B82F6" name="User %" />
                <Bar dataKey="system" stackId="a" fill="#8B5CF6" name="System %" />
                <Bar dataKey="iowait" stackId="a" fill="#F59E0B" name="IO Wait %" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Nagios Service Checks & Logs */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-7">
          <div className="flex items-center gap-2 mb-4">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            <h3 className="text-sm font-semibold">Nagios Service Checks</h3>
          </div>
          <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-xs">
            {server.services?.map((chk) => (
              <div key={chk.id} className="py-3 flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold flex items-center gap-2">
                    {chk.service_name}
                    <span className="font-mono text-[11px] text-slate-400">({chk.plugin_name})</span>
                  </div>
                  <div className="font-mono text-slate-500 dark:text-slate-400 mt-1">{chk.output}</div>
                </div>
                <Badge variant={chk.state === "OK" ? "success" : chk.state === "WARNING" ? "warning" : "danger"}>
                  {chk.state}
                </Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 lg:col-span-5">
          <div className="flex items-center gap-2 mb-4">
            <Terminal className="h-4 w-4 text-blue-500" />
            <h3 className="text-sm font-semibold">Recent Host Logs</h3>
          </div>
          <div className="space-y-2.5 text-xs">
            {detail.logs.map((l) => (
              <div key={l.id} className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-blue-400">{l.source}</span>
                  <span className="text-slate-400">{formatRelativeTime(l.timestamp)}</span>
                </div>
                <p className="mt-1 text-slate-600 dark:text-slate-300 font-mono">{l.message}</p>
              </div>
            ))}
            {detail.logs.length === 0 && <p className="text-slate-400">No logs recorded for this host yet.</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}
