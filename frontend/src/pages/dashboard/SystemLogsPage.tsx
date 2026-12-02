import { useEffect, useState } from "react";
import { Download, FileText, Search } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { useDashboardControls } from "@/context/DashboardContext";
import { apiRequest, downloadCsvReport } from "@/lib/api";
import type { LogEntry } from "@/types";

export default function SystemLogsPage() {
  const { refreshTick } = useDashboardControls();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [source, setSource] = useState("all");
  const [level, setLevel] = useState("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    apiRequest<{ logs: LogEntry[] }>(
      `/api/logs?source=${source}&level=${level}&search=${encodeURIComponent(search)}`
    )
      .then((res) => setLogs(res.logs))
      .catch(() => {});
  }, [source, level, search, refreshTick]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-2xl font-bold">System &amp; Execution Logs</h1>
            <DemoBanner variant="live" label="UNIFIED LOG STREAM" />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Audit trail across Terraform, Puppet, Nagios Core, Ansible playbooks, and authentication events.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => downloadCsvReport("logs")}>
          <Download className="h-3.5 w-3.5" /> Export Logs CSV
        </Button>
      </div>

      <Card className="p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search log messages or hostname..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-1.5 text-sm focus:outline-none"
          />
        </div>
        <select
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs"
        >
          <option value="all">All Sources</option>
          <option value="Nagios">Nagios</option>
          <option value="Ansible">Ansible</option>
          <option value="Puppet">Puppet</option>
          <option value="Terraform">Terraform</option>
          <option value="Auth">Auth</option>
          <option value="System">System</option>
        </select>
        <select
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          className="h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs"
        >
          <option value="all">All Levels</option>
          <option value="INFO">INFO</option>
          <option value="SUCCESS">SUCCESS</option>
          <option value="WARN">WARN</option>
          <option value="ERROR">ERROR</option>
        </select>
      </Card>

      <Card className="overflow-hidden">
        <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 font-mono text-xs">
          {logs.map((l) => (
            <div key={l.id} className="p-3.5 hover:bg-slate-50 dark:hover:bg-slate-900/40 flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-400">{new Date(l.timestamp).toLocaleString()}</span>
                  <Badge
                    variant={
                      l.level === "ERROR"
                        ? "danger"
                        : l.level === "WARN"
                        ? "warning"
                        : l.level === "SUCCESS"
                        ? "success"
                        : "info"
                    }
                  >
                    {l.level}
                  </Badge>
                  <Badge variant="purple">{l.source}</Badge>
                  <span className="text-blue-400">{l.server_hostname}</span>
                </div>
                <div className="text-slate-800 dark:text-slate-200">{l.message}</div>
                {l.details && <div className="text-slate-400 text-[11px]">{l.details}</div>}
              </div>
            </div>
          ))}
          {logs.length === 0 && (
            <div className="p-10 text-center text-slate-400 font-sans">
              <FileText className="h-8 w-8 mx-auto mb-2 text-slate-500" />
              No log entries match your filter.
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
