import { useEffect, useState } from "react";
import { CheckCircle2, Code2, Wrench } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { AnsibleLogo } from "@/components/ui/TechLogos";
import { apiRequest } from "@/lib/api";

interface AnsibleData {
  data_mode?: string;
  live_infrastructure_connected?: boolean;
  ansible_version: string;
  control_node: string;
  execution_policy: string;
  playbooks: {
    name: string;
    target_group: string;
    approved_actions: string[];
    avg_duration_sec: number;
    success_rate: number;
    description: string;
  }[];
  inventory: { hostname: string; ip_address: string; private_ip: string; group: string; ssh_status: string }[];
  playbook_snippet: string;
}

export default function AnsiblePage() {
  const [data, setData] = useState<AnsibleData | null>(null);

  useEffect(() => {
    apiRequest<AnsibleData>("/api/integrations/ansible").then(setData).catch(() => {});
  }, []);

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <AnsibleLogo className="h-7 w-7" />
            <h1 className="text-2xl font-bold">Ansible Automation</h1>
            <DemoBanner
              variant={data.data_mode === "live" ? "live" : "docker"}
              label={data.data_mode === "live" ? "LIVE ANSIBLE CONTROL NODE" : "ANSIBLE WORKER READY"}
            />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            SSH inventories, allowlisted Apache/SSH recovery playbooks, and post-restart verification checks.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">Engine Version</div>
          <div className="mt-1 font-mono text-sm font-bold text-emerald-500">{data.ansible_version}</div>
        </Card>
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">Control Node</div>
          <div className="mt-1 font-mono text-sm font-bold">{data.control_node}</div>
        </Card>
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">Security Policy</div>
          <div className="mt-1 font-mono text-sm font-bold text-blue-400">{data.execution_policy}</div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-7 space-y-3">
          <div className="flex items-center gap-2 mb-2">
            <Wrench className="h-4 w-4 text-emerald-500" />
            <h3 className="text-sm font-semibold">Allowlisted Recovery Playbooks</h3>
          </div>
          {data.playbooks.map((pb) => (
            <div key={pb.name} className="rounded-xl border border-slate-200/70 dark:border-slate-800/70 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-emerald-400">{pb.name}</span>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{pb.target_group}</Badge>
                  <Badge variant="success">{pb.success_rate}% OK</Badge>
                </div>
              </div>
              <p className="mt-1.5 text-slate-500 dark:text-slate-400">{pb.description}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {pb.approved_actions.map((act) => (
                  <span key={act} className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-900 px-2 py-0.5 font-mono text-[11px]">
                    <CheckCircle2 className="h-3 w-3 text-emerald-500" /> {act}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </Card>

        <div className="lg:col-span-5 space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <Code2 className="h-4 w-4 text-blue-500" />
              <h3 className="text-sm font-semibold">recover_apache.yml</h3>
            </div>
            <pre className="rounded-xl bg-slate-950 border border-slate-800 p-4 text-[11px] font-mono text-emerald-300 overflow-x-auto leading-relaxed">
              {data.playbook_snippet}
            </pre>
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-semibold mb-3">Managed Inventory</h3>
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-xs">
              {data.inventory.map((inv) => (
                <div key={inv.hostname} className="py-2 flex items-center justify-between font-mono">
                  <span>{inv.hostname}</span>
                  <span className="text-slate-400">{inv.private_ip}</span>
                  <Badge variant="info">{inv.group}</Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
