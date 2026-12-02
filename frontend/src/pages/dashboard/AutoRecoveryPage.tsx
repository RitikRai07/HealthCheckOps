import { useEffect, useState } from "react";
import { CheckCircle2, Lock, PauseCircle, Play, ShieldCheck, Terminal, XCircle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { useAuth } from "@/context/AuthContext";
import { useDashboardControls } from "@/context/DashboardContext";
import { useToast } from "@/context/ToastContext";
import { apiRequest } from "@/lib/api";
import { formatRelativeTime } from "@/lib/utils";
import type { RecoveryRun, ServerNode } from "@/types";

interface Guardrails {
  auto_recovery_enabled: boolean;
  recovery_approval_mode: string;
  recovery_cooldown_sec: number;
  recovery_max_retries: number;
  puppet_coordination_paused: boolean;
  active_locks: number[];
  ansible_binary_available: boolean;
  ansible_inventory_present: boolean;
}

export default function AutoRecoveryPage() {
  const { user } = useAuth();
  const { refreshTick } = useDashboardControls();
  const { toast } = useToast();

  const [runs, setRuns] = useState<RecoveryRun[]>([]);
  const [summary, setSummary] = useState({ total_runs: 0, succeeded: 0, failed: 0, pending_approval: 0, success_rate: 100, avg_duration_sec: 0 });
  const [guardrails, setGuardrails] = useState<Guardrails | null>(null);
  const [playbooks, setPlaybooks] = useState<Record<string, string>>({});
  const [servers, setServers] = useState<ServerNode[]>([]);
  const [targetServerId, setTargetServerId] = useState<number>(2);
  const [selectedPlaybook, setSelectedPlaybook] = useState("recover_apache.yml");
  const [running, setRunning] = useState(false);

  const loadData = () => {
    apiRequest<{
      summary: typeof summary;
      guardrails: Guardrails;
      approved_playbooks: Record<string, string>;
      recoveries: RecoveryRun[];
    }>("/api/recovery")
      .then((res) => {
        setSummary(res.summary);
        setGuardrails(res.guardrails);
        setPlaybooks(res.approved_playbooks);
        setRuns(res.recoveries);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
    apiRequest<{ servers: ServerNode[] }>("/api/servers")
      .then((res) => {
        setServers(res.servers);
        const web1 = res.servers.find((s) => s.hostname === "hc-web-01");
        if (web1) setTargetServerId(web1.id);
      })
      .catch(() => {});
  }, [refreshTick]);

  const handleTrigger = async () => {
    setRunning(true);
    try {
      const res = await apiRequest<RecoveryRun>("/api/recovery/run", {
        method: "POST",
        body: JSON.stringify({
          server_id: targetServerId,
          playbook_name: selectedPlaybook,
          trigger_source: "Manual Operator Console",
        }),
      });
      toast(`Playbook ${res.playbook_name} ${res.status}`, { description: `${res.run_id} on ${res.server_hostname}`, type: "success" });
      loadData();
    } catch (err) {
      toast("Execution blocked or failed", { description: err instanceof Error ? err.message : "", type: "error" });
    } finally {
      setRunning(false);
    }
  };

  const handleApproval = async (id: number, decision: "approve" | "reject") => {
    try {
      await apiRequest(`/api/recovery/${id}/${decision}`, { method: "POST" });
      toast(`Recovery action ${decision}d`, { type: decision === "approve" ? "success" : "warning" });
      loadData();
    } catch (err) {
      toast("Action failed", { description: err instanceof Error ? err.message : "", type: "error" });
    }
  };

  const togglePuppetPause = async () => {
    if (!guardrails) return;
    try {
      await apiRequest("/api/recovery/puppet-coordination", {
        method: "POST",
        body: JSON.stringify({ paused: !guardrails.puppet_coordination_paused }),
      });
      toast(`Puppet enforcement ${!guardrails.puppet_coordination_paused ? "paused" : "resumed"}`, { type: "info" });
      loadData();
    } catch (err) {
      toast("Failed", { description: err instanceof Error ? err.message : "", type: "error" });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-2xl font-bold">Auto Recovery Engine</h1>
            <DemoBanner label="ALLOWLISTED PLAYBOOKS • GUARDED EXECUTION" />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Controlled Ansible recovery runs with retry limits, cooldowns, concurrency locks, and manual approval gates.
          </p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400 uppercase">Total Playbook Runs</div>
          <div className="mt-2 font-mono text-3xl font-bold">{summary.total_runs}</div>
        </Card>
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400 uppercase">Successful</div>
          <div className="mt-2 font-mono text-3xl font-bold text-emerald-500">{summary.succeeded}</div>
        </Card>
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400 uppercase">Success Rate</div>
          <div className="mt-2 font-mono text-3xl font-bold text-blue-500">{summary.success_rate}%</div>
        </Card>
        <Card dashed className="p-4">
          <div className="text-xs text-slate-400 uppercase">Avg Execution Time</div>
          <div className="mt-2 font-mono text-3xl font-bold text-purple-400">{summary.avg_duration_sec}s</div>
        </Card>
      </div>

      {/* Safety Guardrails & Puppet Coordination Panel */}
      {guardrails && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-semibold">Recovery Guardrails &amp; Puppet Coordination</h3>
            </div>
            {user?.role === "admin" && (
              <Button size="sm" variant="outline" onClick={togglePuppetPause}>
                <PauseCircle className="h-3.5 w-3.5" />
                {guardrails.puppet_coordination_paused ? "Resume Puppet Enforcement" : "Pause Puppet for Test"}
              </Button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3">
              <span className="text-slate-400 block">Approval Mode</span>
              <span className="font-mono font-bold text-blue-400 uppercase">{guardrails.recovery_approval_mode}</span>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3">
              <span className="text-slate-400 block">Cooldown Window</span>
              <span className="font-mono font-bold">{guardrails.recovery_cooldown_sec}s</span>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3">
              <span className="text-slate-400 block">Max Retries (15m)</span>
              <span className="font-mono font-bold">{guardrails.recovery_max_retries} attempts</span>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3">
              <span className="text-slate-400 block">Puppet Coordination</span>
              <span className={`font-mono font-bold ${guardrails.puppet_coordination_paused ? "text-amber-400" : "text-emerald-500"}`}>
                {guardrails.puppet_coordination_paused ? "PAUSED FOR TEST" : "ENFORCING"}
              </span>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3">
              <span className="text-slate-400 block">Live Ansible CLI / Inv</span>
              <span className={`font-mono font-bold ${guardrails.ansible_binary_available && guardrails.ansible_inventory_present ? "text-emerald-500" : "text-amber-400"}`}>
                {guardrails.ansible_binary_available && guardrails.ansible_inventory_present ? "READY" : "NOT DEPLOYED"}
              </span>
            </div>
          </div>
        </Card>
      )}

      {/* Controlled Playbook Launcher */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-500" /> Controlled Recovery Playbook Launcher
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Only approved allowlisted playbooks can be executed. Viewer accounts have read-only visibility.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={targetServerId}
              onChange={(e) => setTargetServerId(Number(e.target.value))}
              className="h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-mono"
            >
              {servers.map((s) => (
                <option key={s.id} value={s.id}>{s.hostname}</option>
              ))}
            </select>
            <select
              value={selectedPlaybook}
              onChange={(e) => setSelectedPlaybook(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-mono"
            >
              {Object.keys(playbooks).map((pb) => (
                <option key={pb} value={pb}>{pb}</option>
              ))}
            </select>
            {user?.role === "admin" ? (
              <Button size="sm" onClick={handleTrigger} disabled={running}>
                <Play className="h-3.5 w-3.5" /> {running ? "Executing..." : "Run Approved Playbook"}
              </Button>
            ) : (
              <Badge variant="warning">Admin role required to execute</Badge>
            )}
          </div>
        </div>
      </Card>

      {/* Execution History */}
      <div className="space-y-4">
        {runs.map((run) => (
          <Card key={run.id} className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <CheckCircle2 className={`h-5 w-5 ${run.status === "SUCCESS" ? "text-emerald-500" : run.status === "PENDING_APPROVAL" ? "text-amber-500" : "text-rose-500"}`} />
                <span className="font-mono text-sm font-bold">{run.run_id}</span>
                <Badge variant="purple">{run.playbook_name}</Badge>
                <span className="font-mono text-xs text-blue-400">{run.server_hostname}</span>
                <Badge variant={run.is_simulated ? "outline" : "success"}>{run.is_simulated ? "SIMULATED" : "LIVE"}</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant={run.status === "SUCCESS" ? "success" : run.status === "PENDING_APPROVAL" ? "warning" : "danger"}>{run.status}</Badge>
                <span className="font-mono text-slate-400">{(run.duration_ms / 1000).toFixed(1)}s</span>
                <span className="text-slate-400">• {formatRelativeTime(run.created_at)}</span>
                {user?.role === "admin" && run.status === "PENDING_APPROVAL" && (
                  <>
                    <Button size="sm" onClick={() => handleApproval(run.id, "approve")}>Approve</Button>
                    <Button size="sm" variant="danger" onClick={() => handleApproval(run.id, "reject")}>
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </Button>
                  </>
                )}
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {run.steps.map((st, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200/70 dark:border-slate-800/70 p-2.5 text-xs">
                  <div className="flex items-center justify-between text-emerald-500 font-semibold">
                    <span>Step {idx + 1}</span>
                    <span className="font-mono">{st.duration}</span>
                  </div>
                  <div className="mt-1 text-slate-600 dark:text-slate-300">{st.step}</div>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 font-mono text-[11px] text-emerald-400 whitespace-pre-wrap overflow-x-auto">
              <div className="flex items-center gap-1.5 text-slate-400 mb-1.5">
                <Terminal className="h-3.5 w-3.5" /> Ansible Playbook Output ({run.is_simulated ? "Simulated" : "Live"})
              </div>
              {run.command_output}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
