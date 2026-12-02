import { useEffect, useState } from "react";
import { Cloud, Code2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { TerraformLogo } from "@/components/ui/TechLogos";
import { apiRequest } from "@/lib/api";

interface TerraformData {
  workspace: string;
  terraform_version: string;
  backend: string;
  aws_region: string;
  vpc_cidr: string;
  state_serial: number;
  last_plan_status: string;
  resources: { address: string; type: string; name: string; provider: string; status: string; details: string }[];
  hcl_snippet: string;
}

export default function TerraformPage() {
  const [data, setData] = useState<TerraformData | null>(null);

  useEffect(() => {
    apiRequest<TerraformData>("/api/integrations/terraform").then(setData).catch(() => {});
  }, []);

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <TerraformLogo className="h-7 w-7" />
            <h1 className="text-2xl font-bold">Terraform Infrastructure</h1>
            <DemoBanner variant="docker" label="TERRAFORM CLI VALIDATED • AWS BLUEPRINT" />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            AWS EC2, VPC, Subnet, and Security Group IaC templates validated inside the Terraform container.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">Workspace</div>
          <div className="mt-1 font-mono text-sm font-bold">{data.workspace}</div>
        </Card>
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">Terraform / Region</div>
          <div className="mt-1 font-mono text-sm font-bold text-blue-400">v{data.terraform_version} • {data.aws_region}</div>
        </Card>
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">VPC CIDR</div>
          <div className="mt-1 font-mono text-sm font-bold text-emerald-500">{data.vpc_cidr}</div>
        </Card>
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400">Planned Resources</div>
          <div className="mt-1 font-mono text-sm font-bold text-purple-400">{data.resources.length} resources</div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-7 overflow-hidden">
          <div className="flex items-center gap-2 mb-4">
            <Cloud className="h-4 w-4 text-blue-500" />
            <h3 className="text-sm font-semibold">Planned AWS Resource Graph</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Address</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Configuration Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {data.resources.map((r) => (
                  <tr key={r.address}>
                    <td className="py-3 pr-3 font-mono font-semibold text-blue-400">{r.address}</td>
                    <td className="py-3 pr-3"><Badge variant="warning">{r.status}</Badge></td>
                    <td className="py-3 text-slate-500 dark:text-slate-300">{r.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-5 lg:col-span-5">
          <div className="flex items-center gap-2 mb-3">
            <Code2 className="h-4 w-4 text-purple-400" />
            <h3 className="text-sm font-semibold">HCL Blueprint (main.tf)</h3>
          </div>
          <pre className="rounded-xl bg-slate-950 border border-slate-800 p-4 text-[11px] font-mono text-emerald-300 overflow-x-auto leading-relaxed">
            {data.hcl_snippet}
          </pre>
        </Card>
      </div>
    </div>
  );
}
