import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Plus, Search } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { useAuth } from "@/context/AuthContext";
import { useDashboardControls } from "@/context/DashboardContext";
import { useToast } from "@/context/ToastContext";
import { apiRequest } from "@/lib/api";
import { formatRelativeTime } from "@/lib/utils";
import type { IncidentItem, ServerNode } from "@/types";

export default function IncidentsPage() {
  const { user } = useAuth();
  const { refreshTick } = useDashboardControls();
  const { toast } = useToast();

  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [summary, setSummary] = useState({ total: 0, active: 0, resolved: 0, critical: 0, avg_mttr_seconds: 0 });
  const [servers, setServers] = useState<ServerNode[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [newForm, setNewForm] = useState({
    server_id: 1,
    service_name: "Apache HTTP Service",
    severity: "WARNING",
    title: "Apache worker latency spike",
    description: "Manual incident logged from Operations Console.",
  });

  const loadData = () => {
    apiRequest<{ summary: typeof summary; incidents: IncidentItem[] }>(
      `/api/incidents?status=${statusFilter}&search=${encodeURIComponent(search)}`
    )
      .then((res) => {
        setSummary(res.summary);
        setIncidents(res.incidents);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
    apiRequest<{ servers: ServerNode[] }>("/api/servers")
      .then((res) => {
        setServers(res.servers);
        if (res.servers.length > 0) setNewForm((f) => ({ ...f, server_id: res.servers[0].id }));
      })
      .catch(() => {});
  }, [statusFilter, search, refreshTick]);

  const updateStatus = async (id: number, status: string) => {
    try {
      await apiRequest(`/api/incidents/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      toast(`Incident updated to ${status}`, { type: "success" });
      loadData();
    } catch (err) {
      toast("Failed", { description: err instanceof Error ? err.message : "", type: "error" });
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/api/incidents", {
        method: "POST",
        body: JSON.stringify(newForm),
      });
      toast("Incident created", { type: "warning" });
      setShowModal(false);
      loadData();
    } catch (err) {
      toast("Failed", { description: err instanceof Error ? err.message : "", type: "error" });
    }
  };

  const pieData = [
    { name: "Active", value: summary.active, color: "#EF4444" },
    { name: "Resolved", value: summary.resolved, color: "#10B981" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-2xl font-bold">Incidents &amp; Alert Response</h1>
            <DemoBanner variant="live" label="LIVE INCIDENT STREAM" />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Live Nagios alerts, operator warnings, and automated Ansible recovery timelines.
          </p>
        </div>

        {user?.role === "admin" && (
          <Button size="sm" onClick={() => setShowModal(true)}>
            <Plus className="h-4 w-4" /> Log Incident
          </Button>
        )}
      </div>

      {/* Top Summary Strip inspired by Incident War Room & Incidents screenshots */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-4 flex items-center gap-4">
          <div className="h-28 w-28 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" innerRadius={32} outerRadius={46} paddingAngle={3}>
                  {pieData.map((d) => (
                    <Cell key={d.name} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 text-xs flex-1">
            <div className="text-sm font-semibold">Alert Status</div>
            <div className="flex justify-between"><span className="text-rose-400">Active</span><span className="font-mono font-bold">{summary.active}</span></div>
            <div className="flex justify-between"><span className="text-emerald-400">Resolved</span><span className="font-mono font-bold">{summary.resolved}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Total</span><span className="font-mono font-bold">{summary.total}</span></div>
          </div>
        </Card>

        <div className="lg:col-span-8 grid gap-4 sm:grid-cols-4">
          <Card dashed className="p-4">
            <div className="text-[11px] uppercase text-slate-400">Active Alerts</div>
            <div className="mt-2 font-mono text-3xl font-bold text-rose-500">{summary.active}</div>
            <div className="text-xs text-slate-400 mt-1">Requires attention</div>
          </Card>
          <Card dashed className="p-4">
            <div className="text-[11px] uppercase text-slate-400">Critical Severity</div>
            <div className="mt-2 font-mono text-3xl font-bold text-amber-500">{summary.critical}</div>
            <div className="text-xs text-slate-400 mt-1">All-time recorded</div>
          </Card>
          <Card dashed className="p-4">
            <div className="text-[11px] uppercase text-slate-400">Auto-Resolved</div>
            <div className="mt-2 font-mono text-3xl font-bold text-emerald-500">{summary.resolved}</div>
            <div className="text-xs text-slate-400 mt-1">Verified via Nagios</div>
          </Card>
          <Card dashed className="p-4">
            <div className="text-[11px] uppercase text-slate-400">Avg MTTR</div>
            <div className="mt-2 font-mono text-3xl font-bold text-blue-500">{summary.avg_mttr_seconds}s</div>
            <div className="text-xs text-slate-400 mt-1">Simulated recovery</div>
          </Card>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search incident code, host, title..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-1.5 text-sm focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["all", "TRIGGERED", "ACKNOWLEDGED", "RESOLVED"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                statusFilter === st
                  ? "bg-blue-500/15 text-blue-500 border border-blue-500/30"
                  : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </Card>

      {/* Incident List */}
      <div className="space-y-3">
        {incidents.map((inc) => (
          <Card key={inc.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-blue-500">{inc.code}</span>
                  <Badge variant={inc.severity === "CRITICAL" ? "danger" : "warning"}>{inc.severity}</Badge>
                  <Badge variant={inc.status === "RESOLVED" ? "success" : "warning"}>{inc.status}</Badge>
                  <span className="font-mono text-xs text-slate-400">{inc.server_hostname} • {inc.service_name}</span>
                </div>
                <h3 className="text-base font-semibold">{inc.title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{inc.description}</p>
                <div className="text-[11px] text-slate-400 pt-1">
                  Mode: <span className="text-purple-400 font-medium">{inc.response_mode}</span> • Detected {formatRelativeTime(inc.detected_at)}
                  {inc.mttr_seconds != null && (
                    <> • MTTR: <span className="font-mono text-emerald-500">{inc.mttr_seconds}s</span></>
                  )}
                </div>
              </div>

              {user?.role === "admin" && inc.status !== "RESOLVED" && (
                <div className="flex items-center gap-2">
                  {inc.status !== "ACKNOWLEDGED" && (
                    <Button size="sm" variant="outline" onClick={() => updateStatus(inc.id, "ACKNOWLEDGED")}>
                      Acknowledge
                    </Button>
                  )}
                  <Button size="sm" onClick={() => updateStatus(inc.id, "RESOLVED")}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Resolve
                  </Button>
                </div>
              )}
            </div>
          </Card>
        ))}

        {incidents.length === 0 && (
          <Card className="p-10 text-center text-sm text-slate-400">
            <AlertTriangle className="h-8 w-8 mx-auto mb-2 text-slate-500" />
            No incidents match your filter.
          </Card>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <Card className="w-full max-w-md p-6">
            <h2 className="text-lg font-bold mb-4">Create Demo Incident</h2>
            <form onSubmit={handleCreate} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Target Server</label>
                <select
                  value={newForm.server_id}
                  onChange={(e) => setNewForm({ ...newForm, server_id: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  {servers.map((s) => (
                    <option key={s.id} value={s.id}>{s.hostname}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Severity</label>
                <select
                  value={newForm.severity}
                  onChange={(e) => setNewForm({ ...newForm, severity: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="WARNING">WARNING</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Title</label>
                <input
                  required
                  value={newForm.title}
                  onChange={(e) => setNewForm({ ...newForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Description</label>
                <textarea
                  rows={3}
                  required
                  value={newForm.description}
                  onChange={(e) => setNewForm({ ...newForm, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowModal(false)}>Cancel</Button>
                <Button type="submit" size="sm">Create Incident</Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
