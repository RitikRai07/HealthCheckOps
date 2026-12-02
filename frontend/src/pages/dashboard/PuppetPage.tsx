import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Code2, Layers, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { PuppetLogo } from "@/components/ui/TechLogos";
import { apiRequest } from "@/lib/api";
import { formatRelativeTime } from "@/lib/utils";

interface PuppetReportItem {
  id: number;
  hostname: string;
  environment: string;
  status: string;
  changed_resources: number;
  failed_resources: number;
  total_resources: number;
  config_version: string;
  drift_details: string[];
  errors: string[];
  data_source: string;
  reported_at: string | null;
}

interface PuppetData {
  data_mode?: string;
  puppet_server: string;
  environment: string;
  catalog_version: string;
  compliance_rate: number;
  classes: { name: string; module: string; nodes: number; resources: number; status: string; description: string }[];
  nodes: { hostname: string; environment: string; last_run: string; status: string; apache_status: string; freshness?: string }[];
  reports?: PuppetReportItem[];
  manifest_snippet: string;
}

export default function PuppetPage() {
  const [data, setData] = useState<PuppetData | null>(null);

  useEffect(() => {
    apiRequest<PuppetData>("/api/integrations/puppet").then(setData).catch(() => {});
  }, []);

  if (!data) return null;
  const reports = data.reports || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <PuppetLogo className="h-7 w-7" />
            <h1 className="text-2xl font-bold">Puppet Configuration Management</h1>
            <DemoBanner
              variant={data.data_mode === "live" ? "live" : "docker"}
              label={data.data_mode === "live" ? "LIVE PUPPET REPORTS ACTIVE" : "PUPPET MASTER READY"}
            />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Master-Agent desired-state enforcement, drift detection, and live catalog synchronization reports.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">Puppet Server</div>
          <div className="mt-1 font-mono text-sm font-bold">{data.puppet_server}</div>
        </Card>
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">Catalog Version</div>
          <div className="mt-1 font-mono text-sm font-bold text-purple-400">{data.catalog_version}</div>
        </Card>
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">Fleet Compliance</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-500">{data.compliance_rate}%</div>
        </Card>
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">Catalog Reports</div>
          <div className="mt-1 font-mono text-2xl font-bold text-blue-400">{reports.length}</div>
        </Card>
      </div>

      {/* Puppet Configuration & Drift Reports */}
      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-emerald-500" />
            <h3 className="text-sm font-semibold">Recent Puppet Catalog Reports (Drift &amp; Errors)</h3>
          </div>
          <span className="text-xs text-slate-400 font-mono">Webhook: POST /api/integrations/puppet/report</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 uppercase border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3">Host</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Changed</th>
                <th className="py-2 pr-3">Failed</th>
                <th className="py-2 pr-3">Source</th>
                <th className="py-2 pr-3">Drift / Error Details</th>
                <th className="py-2">Last Sync</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {reports.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 font-mono font-semibold">{r.hostname}</td>
                  <td className="py-2.5 pr-3">
                    <Badge variant={r.status === "failed" ? "danger" : r.status === "changed" ? "warning" : "success"}>
                      {r.status}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-3 font-mono">{r.changed_resources}</td>
                  <td className="py-2.5 pr-3 font-mono text-rose-400">{r.failed_resources}</td>
                  <td className="py-2.5 pr-3">
                    <Badge variant={r.data_source === "live" ? "success" : "outline"}>{r.data_source}</Badge>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-400 max-w-md">
                    {r.errors.length > 0 ? (
                      <span className="text-rose-400 flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {r.errors.join("; ")}
                      </span>
                    ) : r.drift_details.length > 0 ? (
                      <span className="text-amber-400">{r.drift_details.join("; ")}</span>
                    ) : (
                      "No configuration drift"
                    )}
                  </td>
                  <td className="py-2.5 text-slate-400">{formatRelativeTime(r.reported_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5 space-y-3">
          <div className="flex items-center gap-2 mb-2">
            <Layers className="h-4 w-4 text-purple-500" />
            <h3 className="text-sm font-semibold">Puppet Classes &amp; Modules</h3>
          </div>
          {data.classes.map((cls) => (
            <div key={cls.name} className="rounded-xl border border-slate-200/70 dark:border-slate-800/70 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-purple-400">{cls.name}</span>
                <Badge variant="success">{cls.status}</Badge>
              </div>
              <p className="mt-1 text-slate-500 dark:text-slate-400">{cls.description}</p>
              <div className="mt-2 font-mono text-[11px] text-slate-400">
                Module: {cls.module} • {cls.nodes} nodes • {cls.resources} resources
              </div>
            </div>
          ))}
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <Code2 className="h-4 w-4 text-emerald-500" />
              <h3 className="text-sm font-semibold">Apache Manifest (init.pp)</h3>
            </div>
            <pre className="rounded-xl bg-slate-950 border border-slate-800 p-4 text-[11px] font-mono text-purple-300 overflow-x-auto leading-relaxed">
              {data.manifest_snippet}
            </pre>
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-semibold mb-3">Agent Node Convergence</h3>
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-xs">
              {data.nodes.map((n) => (
                <div key={n.hostname} className="py-2.5 flex items-center justify-between">
                  <div>
                    <span className="font-mono font-semibold">{n.hostname}</span>
                    <span className="text-slate-400 ml-2">({n.environment})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={n.freshness === "live" ? "success" : "outline"}>{n.freshness || "simulated"}</Badge>
                    <span className="text-slate-400">{n.last_run}</span>
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
