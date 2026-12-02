import { useEffect, useState } from "react";
import { Activity, ShieldAlert, Terminal } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { NagiosLogo } from "@/components/ui/TechLogos";
import { apiRequest } from "@/lib/api";
import { formatRelativeTime } from "@/lib/utils";

interface NagiosCheckItem {
  id: number;
  hostname: string;
  service_name: string;
  plugin_name: string;
  state: string;
  output: string;
  response_ms: number;
  last_check: string | null;
  freshness: string;
}

interface NagiosData {
  data_mode?: string;
  nagios_version: string;
  controller_host: string;
  check_interval: string;
  event_handler_mode: string;
  architecture_note: string;
  plugins: { name: string; target: string; threshold: string }[];
  checks?: NagiosCheckItem[];
  config_snippet: string;
}

export default function NagiosPage() {
  const [data, setData] = useState<NagiosData | null>(null);

  useEffect(() => {
    apiRequest<NagiosData>("/api/integrations/nagios").then(setData).catch(() => {});
  }, []);

  if (!data) return null;
  const checks = data.checks || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <NagiosLogo className="h-7 w-7" />
            <h1 className="text-2xl font-bold">Nagios Core Monitoring</h1>
            <DemoBanner
              variant={data.data_mode === "live" ? "live" : "docker"}
              label={data.data_mode === "live" ? "LIVE NAGIOS TELEMETRY" : "NAGIOS CORE 4.5"}
            />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Active host/service checks, custom Python/Bash NRPE plugins, and automated event-handler recovery triggers.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 p-4 flex items-start gap-3 text-xs text-blue-700 dark:text-blue-300">
        <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
        <div>
          <strong className="block mb-0.5">Event-Handler Boundary:</strong>
          {data.architecture_note}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">Monitoring Engine</div>
          <div className="mt-1 font-mono text-sm font-bold text-amber-400">{data.nagios_version}</div>
        </Card>
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">Controller Host</div>
          <div className="mt-1 font-mono text-sm font-bold">{data.controller_host}</div>
        </Card>
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">Ingestion Webhook</div>
          <div className="mt-1 font-mono text-xs font-bold text-emerald-500">POST /api/integrations/nagios/ingest</div>
        </Card>
      </div>

      {/* Live / Simulated Service Check Freshness Table */}
      <Card className="p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Nagios Check Telemetry &amp; Data Freshness</h3>
          <span className="text-xs text-slate-400">{checks.length} checks tracked</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 uppercase border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3">Host</th>
                <th className="py-2 pr-3">Service</th>
                <th className="py-2 pr-3">State</th>
                <th className="py-2 pr-3">Freshness</th>
                <th className="py-2 pr-3">Output</th>
                <th className="py-2">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {checks.slice(0, 12).map((chk) => (
                <tr key={chk.id}>
                  <td className="py-2.5 pr-3 font-mono font-semibold">{chk.hostname}</td>
                  <td className="py-2.5 pr-3">{chk.service_name}</td>
                  <td className="py-2.5 pr-3">
                    <Badge variant={chk.state === "OK" ? "success" : chk.state === "WARNING" ? "warning" : "danger"}>
                      {chk.state}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-3">
                    <Badge variant={chk.freshness === "live" ? "success" : chk.freshness === "stale" ? "warning" : "outline"}>
                      {chk.freshness}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-slate-400 max-w-md truncate">{chk.output}</td>
                  <td className="py-2.5 text-slate-400">{formatRelativeTime(chk.last_check)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-6">
          <div className="flex items-center gap-2 mb-4">
            <Activity className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-semibold">Configured Monitoring Plugins</h3>
          </div>
          <div className="space-y-2.5 text-xs">
            {data.plugins.map((pl) => (
              <div key={pl.name} className="rounded-xl border border-slate-200/70 dark:border-slate-800/70 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-amber-400">{pl.name}</span>
                  <Badge variant="outline">{pl.target}</Badge>
                </div>
                <div className="text-slate-500 dark:text-slate-400 mt-1">{pl.threshold}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 lg:col-span-6">
          <div className="flex items-center gap-2 mb-3">
            <Terminal className="h-4 w-4 text-emerald-500" />
            <h3 className="text-sm font-semibold">Service &amp; Event-Handler Config</h3>
          </div>
          <pre className="rounded-xl bg-slate-950 border border-slate-800 p-4 text-[11px] font-mono text-amber-300 overflow-x-auto leading-relaxed">
            {data.config_snippet}
          </pre>
        </Card>
      </div>
    </div>
  );
}
