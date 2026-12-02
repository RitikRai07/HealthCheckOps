import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Cloud,
  FileText,
  FlaskConical,
  GitBranch,
  Layers,
  LayoutDashboard,
  RefreshCw,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Terminal,
  Wrench,
  X,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

const COMMAND_PAGES = [
  { label: "Overview Dashboard", path: "/dashboard", icon: LayoutDashboard, group: "Pages" },
  { label: "Servers Inventory", path: "/dashboard/servers", icon: Server, group: "Pages" },
  { label: "Live Monitoring", path: "/dashboard/monitoring", icon: Activity, group: "Pages" },
  { label: "Service Health", path: "/dashboard/services", icon: ShieldCheck, group: "Pages" },
  { label: "Incidents Board", path: "/dashboard/incidents", icon: AlertTriangle, group: "Pages" },
  { label: "Auto Recovery", path: "/dashboard/recovery", icon: RefreshCw, group: "Pages" },
  { label: "Terraform Infrastructure", path: "/dashboard/terraform", icon: Cloud, group: "Pages" },
  { label: "Puppet Configuration", path: "/dashboard/puppet", icon: Layers, group: "Pages" },
  { label: "Nagios Monitoring", path: "/dashboard/nagios", icon: Terminal, group: "Pages" },
  { label: "Ansible Automation", path: "/dashboard/ansible", icon: Wrench, group: "Pages" },
  { label: "Failure Simulation Lab", path: "/dashboard/simulation", icon: FlaskConical, group: "Pages" },
  { label: "Analytics & Reports", path: "/dashboard/analytics", icon: BarChart3, group: "Pages" },
  { label: "System Logs", path: "/dashboard/logs", icon: FileText, group: "Pages" },
  { label: "Notifications", path: "/dashboard/notifications", icon: Bell, group: "Pages" },
  { label: "Architecture & Topology", path: "/dashboard/architecture", icon: GitBranch, group: "Pages" },
  { label: "Settings & Profile", path: "/dashboard/settings", icon: Settings, group: "Pages" },
];

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{
    servers: { id: number; hostname: string; ip_address: string; status: string }[];
    incidents: { id: number; code: string; title: string; status: string }[];
  }>({ servers: [], incidents: [] });
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const q = query.trim();
    if (!q) {
      setResults({ servers: [], incidents: [] });
      return;
    }
    const timer = setTimeout(() => {
      apiRequest<{
        servers: { id: number; hostname: string; ip_address: string; status: string }[];
        incidents: { id: number; code: string; title: string; status: string }[];
      }>(`/api/dashboard/search?q=${encodeURIComponent(q)}`)
        .then((data) => setResults({ servers: data.servers, incidents: data.incidents }))
        .catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [query, open]);

  if (!open) return null;

  const filteredPages = COMMAND_PAGES.filter((p) =>
    p.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  const go = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-sm pt-20 px-4">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to page, server hostname, IP, or incident code..."
            className="flex-1 bg-transparent text-sm outline-none text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 space-y-3">
          {results.servers.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Matching Servers
              </div>
              {results.servers.map((s) => (
                <button
                  key={s.id}
                  onClick={() => go(`/dashboard/servers/${s.id}`)}
                  className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800/70"
                >
                  <span className="flex items-center gap-2.5 font-mono">
                    <Server className="h-4 w-4 text-emerald-500" />
                    {s.hostname}
                    <span className="text-xs text-slate-400">{s.ip_address}</span>
                  </span>
                  <span className="text-xs uppercase text-emerald-500">{s.status}</span>
                </button>
              ))}
            </div>
          )}

          {results.incidents.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Matching Incidents
              </div>
              {results.incidents.map((inc) => (
                <button
                  key={inc.id}
                  onClick={() => go("/dashboard/incidents")}
                  className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800/70"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                    <span className="font-mono text-xs">{inc.code}</span>
                    <span className="truncate">{inc.title}</span>
                  </span>
                  <span className="text-xs text-slate-400 ml-2">{inc.status}</span>
                </button>
              ))}
            </div>
          )}

          <div>
            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Navigation
            </div>
            {filteredPages.map((p) => (
              <button
                key={p.path}
                onClick={() => go(p.path)}
                className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70"
              >
                <p.icon className="h-4 w-4 text-blue-500" />
                <span>{p.label}</span>
              </button>
            ))}
            {filteredPages.length === 0 && results.servers.length === 0 && results.incidents.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">No matching results found.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
