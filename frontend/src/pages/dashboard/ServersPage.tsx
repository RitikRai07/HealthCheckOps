import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, Search, Server, ShieldAlert, Wrench } from "lucide-react";
import { Card, Skeleton } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { useAuth } from "@/context/AuthContext";
import { useDashboardControls } from "@/context/DashboardContext";
import { useToast } from "@/context/ToastContext";
import { apiRequest } from "@/lib/api";
import { formatUptime } from "@/lib/utils";
import type { ServerNode } from "@/types";

export default function ServersPage() {
  const { user } = useAuth();
  const { refreshTick } = useDashboardControls();
  const { toast } = useToast();

  const [servers, setServers] = useState<ServerNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");

  const loadServers = () => {
    apiRequest<{ servers: ServerNode[] }>(
      `/api/servers?status=${statusFilter}&search=${encodeURIComponent(search)}`
    )
      .then((res) => setServers(res.servers))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadServers();
  }, [statusFilter, search, refreshTick]);

  const toggleMaintenance = async (srv: ServerNode) => {
    try {
      await apiRequest(`/api/servers/${srv.id}/maintenance`, {
        method: "POST",
        body: JSON.stringify({
          enabled: !srv.maintenance_mode,
          reason: "Toggled from Server Inventory",
        }),
      });
      toast(`Maintenance mode ${!srv.maintenance_mode ? "enabled" : "disabled"} for ${srv.hostname}`, {
        type: "info",
      });
      loadServers();
    } catch (err) {
      toast("Action failed", { description: err instanceof Error ? err.message : "", type: "error" });
    }
  };

  const liveNodes = servers.filter((s) => !s.is_simulated);
  const statusBadge = (status: string) => {
    if (status === "online") return <Badge variant="success">online</Badge>;
    if (status === "degraded") return <Badge variant="warning">degraded</Badge>;
    if (status === "maintenance") return <Badge variant="purple">maintenance</Badge>;
    return <Badge variant="danger">{status}</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-2xl font-bold">Managed Servers (Host Map)</h1>
            <DemoBanner
              variant={liveNodes.length > 0 ? "live" : "demo"}
              label={
                liveNodes.length > 0
                  ? `LIVE INVENTORY • ${liveNodes.length} ACTIVE NODE${liveNodes.length > 1 ? "S" : ""}`
                  : "DEMO INVENTORY • 6 SIMULATED EC2 NODES"
              }
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Live physical laptop host and Docker-managed Nagios, Puppet, and Ansible infrastructure nodes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={viewMode === "cards" ? "secondary" : "outline"}
            size="sm"
            onClick={() => setViewMode("cards")}
          >
            Host Cards
          </Button>
          <Button
            variant={viewMode === "table" ? "secondary" : "outline"}
            size="sm"
            onClick={() => setViewMode("table")}
          >
            Table View
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by hostname, IP address, region..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {["all", "online", "degraded", "maintenance", "offline"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                statusFilter === st
                  ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
                  : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </Card>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-60" />
          ))}
        </div>
      ) : viewMode === "cards" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {servers.map((srv) => (
            <Card key={srv.id} className="p-5 flex flex-col justify-between hover:border-blue-500/40 transition">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500/20 to-emerald-500/20 border border-blue-500/20">
                      <Server className="h-5 w-5 text-blue-400" />
                    </div>
                    <div>
                      <div className="font-mono text-sm font-bold">{srv.hostname}</div>
                      <div className="text-xs text-slate-400">{srv.display_name}</div>
                    </div>
                  </div>
                  {statusBadge(srv.status)}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 font-mono">
                  <div>
                    <span className="text-slate-400 block text-[10px]">PUBLIC IP</span>
                    {srv.ip_address}
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">REGION / OS</span>
                    {srv.region} • {srv.os}
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">UPTIME</span>
                    {formatUptime(srv.uptime_seconds)}
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">APACHE / SSH</span>
                    <span className={srv.apache_status === "active" ? "text-emerald-500" : "text-amber-500"}>
                      {srv.apache_status}
                    </span>{" "}
                    / <span className="text-emerald-500">{srv.ssh_status}</span>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5 text-xs">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-400">CPU</span>
                      <span className="font-mono font-semibold">{srv.cpu_pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${srv.cpu_pct > 75 ? "bg-amber-500" : "bg-emerald-500"}`}
                        style={{ width: `${srv.cpu_pct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-400">Memory ({srv.ram_used_gb}/{srv.ram_total_gb} GB)</span>
                      <span className="font-mono font-semibold">{srv.ram_pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800">
                      <div className="h-full rounded-full bg-purple-500" style={{ width: `${srv.ram_pct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-400">Disk ({srv.disk_used_gb}/{srv.disk_total_gb} GB)</span>
                      <span className="font-mono font-semibold">{srv.disk_pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800">
                      <div className="h-full rounded-full bg-blue-500" style={{ width: `${srv.disk_pct}%` }} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <Link to={`/dashboard/servers/${srv.id}`} className="flex-1">
                  <Button size="sm" className="w-full">
                    <Eye className="h-3.5 w-3.5" /> View Details
                  </Button>
                </Link>
                {user?.role === "admin" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => toggleMaintenance(srv)}
                    title="Toggle maintenance mode"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    {srv.maintenance_mode ? "End Maint." : "Maint."}
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Hostname</th>
                  <th className="px-4 py-3">IP Address</th>
                  <th className="px-4 py-3">OS / Region</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">CPU</th>
                  <th className="px-4 py-3">RAM</th>
                  <th className="px-4 py-3">Disk</th>
                  <th className="px-4 py-3">Uptime</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {servers.map((srv) => (
                  <tr key={srv.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                    <td className="px-4 py-3 font-mono font-semibold">{srv.hostname}</td>
                    <td className="px-4 py-3 font-mono text-slate-400">{srv.ip_address}</td>
                    <td className="px-4 py-3">{srv.os} • {srv.region}</td>
                    <td className="px-4 py-3">{statusBadge(srv.status)}</td>
                    <td className="px-4 py-3 font-mono">{srv.cpu_pct}%</td>
                    <td className="px-4 py-3 font-mono">{srv.ram_pct}%</td>
                    <td className="px-4 py-3 font-mono">{srv.disk_pct}%</td>
                    <td className="px-4 py-3 font-mono">{formatUptime(srv.uptime_seconds)}</td>
                    <td className="px-4 py-3 text-right">
                      <Link to={`/dashboard/servers/${srv.id}`} className="text-blue-500 hover:underline font-medium">
                        Inspect →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {!loading && servers.length === 0 && (
        <Card className="p-10 text-center text-sm text-slate-400">
          <ShieldAlert className="h-8 w-8 mx-auto mb-2 text-slate-500" />
          No servers match your current filter.
        </Card>
      )}
    </div>
  );
}
