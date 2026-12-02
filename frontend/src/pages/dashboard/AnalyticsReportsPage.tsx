import { useEffect, useState } from "react";
import { BarChart3, Download, FileSpreadsheet } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { useToast } from "@/context/ToastContext";
import { apiRequest, downloadCsvReport } from "@/lib/api";

interface AnalyticsData {
  mttr_trend: { day: string; mttr_sec: number; incidents: number }[];
  availability_by_host: { hostname: string; uptime_pct: number; cpu_pct: number; http_ms: number }[];
  recovery_by_playbook: { playbook: string; runs: number; success_rate: number }[];
}

export default function AnalyticsReportsPage() {
  const { toast } = useToast();
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    apiRequest<AnalyticsData>("/api/analytics").then(setData).catch(() => {});
  }, []);

  const handleExport = async (type: "servers" | "incidents" | "recoveries" | "logs") => {
    try {
      await downloadCsvReport(type);
      toast(`Downloaded ${type} CSV report`, { type: "success" });
    } catch (err) {
      toast("Download failed", { description: err instanceof Error ? err.message : "", type: "error" });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-2xl font-bold">Analytics &amp; CSV Reports</h1>
            <DemoBanner variant="live" label="LIVE METRICS & CSV EXPORTS" />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Recovery times, per-host availability, and direct CSV exports from the active SQLite database.
          </p>
        </div>
      </div>

      {/* CSV Download Center */}
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-3">
          <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
          <h3 className="text-sm font-semibold">Operational CSV Report Exports</h3>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { key: "servers" as const, title: "Server Inventory CSV", desc: "CPU, RAM, disk, uptime & Apache status" },
            { key: "incidents" as const, title: "Incidents Report CSV", desc: "Severity, status, response mode & MTTR" },
            { key: "recoveries" as const, title: "Auto-Recovery CSV", desc: "Ansible playbooks, durations & verification" },
            { key: "logs" as const, title: "System Audit Logs CSV", desc: "Nagios, Puppet, Ansible & Auth events" },
          ].map((item) => (
            <div key={item.key} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="text-sm font-semibold">{item.title}</div>
                <div className="text-xs text-slate-400 mt-0.5">{item.desc}</div>
              </div>
              <Button size="sm" variant="outline" onClick={() => handleExport(item.key)}>
                <Download className="h-3.5 w-3.5" /> Download CSV
              </Button>
            </div>
          ))}
        </div>
      </Card>

      {data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="h-4 w-4 text-blue-500" />
              <h3 className="text-sm font-semibold">7-Day Mean Time to Recovery (MTTR Seconds)</h3>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.mttr_trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="day" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} width={35} />
                  <Tooltip contentStyle={{ backgroundColor: "#0B101B", border: "1px solid #334155", borderRadius: "10px", fontSize: "12px" }} />
                  <Line type="monotone" dataKey="mttr_sec" name="MTTR (sec)" stroke="#10B981" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="h-4 w-4 text-purple-500" />
              <h3 className="text-sm font-semibold">CPU % &amp; HTTP Latency by Host</h3>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.availability_by_host}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="hostname" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} width={35} />
                  <Tooltip contentStyle={{ backgroundColor: "#0B101B", border: "1px solid #334155", borderRadius: "10px", fontSize: "12px" }} />
                  <Bar dataKey="cpu_pct" name="CPU %" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="http_ms" name="HTTP ms" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
