import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { useDashboardControls } from "@/context/DashboardContext";
import { apiRequest } from "@/lib/api";
import { formatRelativeTime } from "@/lib/utils";
import type { ServiceCheck } from "@/types";

export default function ServiceHealthPage() {
  const { refreshTick } = useDashboardControls();
  const [services, setServices] = useState<ServiceCheck[]>([]);
  const [stateFilter, setStateFilter] = useState("all");

  useEffect(() => {
    apiRequest<{ services: ServiceCheck[] }>(`/api/services?state=${stateFilter}`)
      .then((res) => setServices(res.services))
      .catch(() => {});
  }, [stateFilter, refreshTick]);

  const okCount = services.filter((s) => s.state === "OK").length;
  const warnCount = services.filter((s) => s.state === "WARNING").length;
  const critCount = services.filter((s) => s.state === "CRITICAL").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-2xl font-bold">Service Health Matrix</h1>
            <DemoBanner variant="live" label="LIVE SERVICE CHECKS • NAGIOS + HOST" />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Live service checks across Apache HTTP, OpenSSH, NRPE host resources, Puppet agent sync, and Windows host telemetry.
          </p>
        </div>
        <div className="flex gap-1.5">
          {["all", "OK", "WARNING", "CRITICAL"].map((st) => (
            <button
              key={st}
              onClick={() => setStateFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                stateFilter === st
                  ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
                  : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">Healthy Checks (OK)</div>
            <div className="font-mono text-2xl font-bold text-emerald-500 mt-1">{okCount}</div>
          </div>
          <CheckCircle2 className="h-7 w-7 text-emerald-500/60" />
        </Card>
        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">Warnings</div>
            <div className="font-mono text-2xl font-bold text-amber-500 mt-1">{warnCount}</div>
          </div>
          <ShieldAlert className="h-7 w-7 text-amber-500/60" />
        </Card>
        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">Critical Failures</div>
            <div className="font-mono text-2xl font-bold text-rose-500 mt-1">{critCount}</div>
          </div>
          <ShieldCheck className="h-7 w-7 text-rose-500/60" />
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-400 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Host</th>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Nagios Plugin</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">RTT</th>
                <th className="px-4 py-3">Status Output</th>
                <th className="px-4 py-3">Last Check</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {services.map((chk) => (
                <tr key={chk.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                  <td className="px-4 py-3 font-mono font-semibold">
                    {chk.server_id ? (
                      <Link to={`/dashboard/servers/${chk.server_id}`} className="text-blue-500 hover:underline">
                        {chk.hostname}
                      </Link>
                    ) : (
                      chk.hostname
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium">{chk.service_name}</td>
                  <td className="px-4 py-3 font-mono text-purple-400">{chk.plugin_name}</td>
                  <td className="px-4 py-3">
                    <Badge variant={chk.state === "OK" ? "success" : chk.state === "WARNING" ? "warning" : "danger"}>
                      {chk.state}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 font-mono">{chk.response_ms}ms</td>
                  <td className="px-4 py-3 font-mono text-slate-500 dark:text-slate-400 max-w-md truncate">
                    {chk.output}
                  </td>
                  <td className="px-4 py-3 text-slate-400">{formatRelativeTime(chk.last_check)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
