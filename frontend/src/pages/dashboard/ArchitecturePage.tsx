import { useEffect, useState } from "react";
import { Activity, Cloud, Layers, Server, ShieldAlert, Wrench } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { apiRequest } from "@/lib/api";

const TOPOLOGY_NODES = [
  {
    id: "ctrl",
    name: "hc-ctrl-01",
    ip: "10.24.1.10",
    role: "Controller (Nagios + Puppet Server + Ansible)",
    color: "border-amber-500/40 bg-amber-500/10 text-amber-400",
    details: "Runs Nagios Core 4.5.4, Puppet Master (:8140), and Ansible 2.17 control plane inside VPC 10.24.0.0/16.",
  },
  {
    id: "web1",
    name: "hc-web-01",
    ip: "10.24.1.21",
    role: "Primary Apache Web Server",
    color: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
    details: "Ubuntu 24.04 LTS • Apache2 HTTP (:80) • Puppet Agent • NRPE daemon • Monitored by Nagios & recovered by recover_apache.yml.",
  },
  {
    id: "web2",
    name: "hc-web-02",
    ip: "10.24.1.22",
    role: "Secondary Apache Web Server",
    color: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
    details: "Ubuntu 24.04 LTS • Multi-AZ web replica in ap-south-1b • Apache2 & SSH enforced by Puppet.",
  },
  {
    id: "api1",
    name: "hc-api-01",
    ip: "10.24.1.31",
    role: "Application API Gateway",
    color: "border-blue-500/40 bg-blue-500/10 text-blue-400",
    details: "Handles upstream API requests and health probes; currently tracked under warning latency threshold.",
  },
  {
    id: "db1",
    name: "hc-db-01",
    ip: "10.24.1.41",
    role: "Telemetry & State Store",
    color: "border-purple-500/40 bg-purple-500/10 text-purple-400",
    details: "Managed Linux data node storing metrics and operational state snapshots.",
  },
];

export default function ArchitecturePage() {
  const [selected, setSelected] = useState(TOPOLOGY_NODES[0]);
  const [integrationStatus, setIntegrationStatus] = useState<{
    overall_data_mode: string;
    tools: {
      terraform: { state: string; inventory_generated: boolean };
      puppet: { state: string; live_reports: number; total_reports: number };
      nagios: { state: string; live_hosts: number; stale_hosts: number };
      ansible: { state: string; approval_mode: string };
    };
  } | null>(null);

  useEffect(() => {
    apiRequest<typeof integrationStatus>("/api/integrations/status")
      .then(setIntegrationStatus)
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-2xl font-bold">Architecture &amp; Infrastructure Topology</h1>
            <DemoBanner variant="live" label="LIVE TOPOLOGY • DOCKER + HOST" />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            System topology connecting the Windows host agent, Docker containers, Nagios monitoring, Puppet enforcement, and Ansible recovery.
          </p>
        </div>
      </div>

      {/* Live Tool Integration Readiness Strip */}
      {integrationStatus && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card dashed className="p-3.5 text-xs">
            <div className="text-slate-400">Terraform Blueprint</div>
            <div className="mt-1 font-mono font-bold text-blue-400">{integrationStatus.tools.terraform.state}</div>
          </Card>
          <Card dashed className="p-3.5 text-xs">
            <div className="text-slate-400">Puppet Integration</div>
            <div className="mt-1 font-mono font-bold text-purple-400">
              {integrationStatus.tools.puppet.state} ({integrationStatus.tools.puppet.total_reports} reports)
            </div>
          </Card>
          <Card dashed className="p-3.5 text-xs">
            <div className="text-slate-400">Nagios Telemetry</div>
            <div className="mt-1 font-mono font-bold text-amber-400">
              {integrationStatus.tools.nagios.state} ({integrationStatus.tools.nagios.live_hosts} live)
            </div>
          </Card>
          <Card dashed className="p-3.5 text-xs">
            <div className="text-slate-400">Ansible Orchestrator</div>
            <div className="mt-1 font-mono font-bold text-emerald-400">
              {integrationStatus.tools.ansible.state}
            </div>
          </Card>
        </div>
      )}

      {/* Interactive Topology Diagram */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-6 lg:col-span-8 ops-grid-bg">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2 text-xs font-mono text-blue-400">
              <Cloud className="h-4 w-4" /> AWS VPC 10.24.0.0/16 (Phase 2 Target Blueprint)
            </div>
            <Badge variant="info">Click node to inspect</Badge>
          </div>

          <div className="flex flex-col items-center space-y-5">
            {/* Controller Node */}
            <button
              onClick={() => setSelected(TOPOLOGY_NODES[0])}
              className={`w-full max-w-md rounded-2xl border p-4 text-left transition ${
                selected.id === "ctrl" ? "ring-2 ring-amber-400 " : ""
              }${TOPOLOGY_NODES[0].color}`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-sm">{TOPOLOGY_NODES[0].name}</span>
                <span className="font-mono text-xs">{TOPOLOGY_NODES[0].ip}</span>
              </div>
              <div className="text-xs mt-1 text-slate-300">{TOPOLOGY_NODES[0].role}</div>
              <div className="mt-2 flex gap-2">
                <Badge variant="warning">Nagios Core</Badge>
                <Badge variant="purple">Puppet Master</Badge>
                <Badge variant="success">Ansible Control</Badge>
              </div>
            </button>

            <div className="flex items-center gap-6 text-[11px] font-mono text-slate-400">
              <span>↓ NRPE / HTTP / SSH Probes</span>
              <span className="text-emerald-400">↑ Event-Handler → Ansible Recovery</span>
            </div>

            {/* Managed Nodes */}
            <div className="grid gap-3 sm:grid-cols-2 w-full">
              {TOPOLOGY_NODES.slice(1).map((node) => (
                <button
                  key={node.id}
                  onClick={() => setSelected(node)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    selected.id === node.id ? "ring-2 ring-emerald-400 " : ""
                  }${node.color}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-sm flex items-center gap-1.5">
                      <Server className="h-3.5 w-3.5" /> {node.name}
                    </span>
                    <span className="font-mono text-xs">{node.ip}</span>
                  </div>
                  <div className="text-xs mt-1 text-slate-300">{node.role}</div>
                </button>
              ))}
            </div>
          </div>
        </Card>

        <Card className="p-5 lg:col-span-4 space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Selected Node Details</div>
          <div>
            <h3 className="font-mono text-lg font-bold text-emerald-400">{selected.name}</h3>
            <p className="text-xs text-slate-400">{selected.role} • {selected.ip}</p>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{selected.details}</p>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-700 dark:text-amber-300 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4" /> Security &amp; Recovery Boundary
            </div>
            <p>
              Nagios detects failures and invokes a restricted event-handler. Only approved playbooks (e.g., Apache restart) execute via dedicated Ansible service credentials.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs pt-2">
            <div className="rounded-xl bg-slate-100 dark:bg-slate-900 p-3 flex items-center gap-2">
              <Layers className="h-4 w-4 text-purple-400" /> Puppet: Enforced
            </div>
            <div className="rounded-xl bg-slate-100 dark:bg-slate-900 p-3 flex items-center gap-2">
              <Activity className="h-4 w-4 text-amber-400" /> Nagios: 60s
            </div>
            <div className="rounded-xl bg-slate-100 dark:bg-slate-900 p-3 flex items-center gap-2 col-span-2">
              <Wrench className="h-4 w-4 text-emerald-400" /> Ansible: Controlled Playbooks Ready
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
