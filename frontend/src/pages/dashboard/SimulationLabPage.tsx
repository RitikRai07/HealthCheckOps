import { useEffect, useState } from "react";
import {
  Activity,
  AlertOctagon,
  CheckCircle2,
  FlaskConical,
  Play,
  RotateCcw,
  Server,
  Terminal,
  Wrench,
} from "lucide-react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { apiRequest } from "@/lib/api";

interface SimStage {
  stage: number;
  key: string;
  title: string;
  tool: string;
  status: string;
  detail: string;
  terminal: string;
}

interface SimServer {
  id: number;
  hostname: string;
  ip_address: string;
  status: string;
  apache_status: string;
  http_response_ms: number;
}

const DEFAULT_STAGES: SimStage[] = [
  { stage: 1, key: "healthy", title: "Healthy Apache Server", tool: "Puppet + Apache2", status: "pending", detail: "Baseline HTTP 200 OK health probe.", terminal: "$ curl -I http://10.24.1.21/healthz -> 200 OK" },
  { stage: 2, key: "failure", title: "Apache Service Failure", tool: "Simulation Injector", status: "pending", detail: "Inject controlled service stop.", terminal: "$ sudo systemctl stop apache2 # [SIMULATED]" },
  { stage: 3, key: "detection", title: "Nagios Failure Detection", tool: "Nagios Core 4.5.4", status: "pending", detail: "3/3 check_http retries fail -> HARD CRITICAL.", terminal: "NAGIOS: HARD CRITICAL -> trigger_ansible_apache_recovery" },
  { stage: 4, key: "recovery", title: "Ansible Recovery Execution", tool: "Ansible Automation", status: "pending", detail: "Execute allowlisted recover_apache.yml.", terminal: "ansible-playbook recover_apache.yml -> changed=1" },
  { stage: 5, key: "restoration", title: "Service Restoration", tool: "Systemd / Apache2", status: "pending", detail: "Apache2 restarted & listening on port 80.", terminal: "$ systemctl is-active apache2 -> active" },
  { stage: 6, key: "verification", title: "Recovery Verification", tool: "Nagios Core + Audit", status: "pending", detail: "Nagios confirms HTTP 200 OK & logs run.", terminal: "NAGIOS RECOVERY: OK (34ms)" },
];

export default function SimulationLabPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [servers, setServers] = useState<SimServer[]>([]);
  const [selectedServerId, setSelectedServerId] = useState<number>(2);
  const [failureType, setFailureType] = useState("apache_stop");
  const [stages, setStages] = useState<SimStage[]>(DEFAULT_STAGES);
  const [activeStageIdx, setActiveStageIdx] = useState<number>(-1);
  const [running, setRunning] = useState(false);
  const [completedMeta, setCompletedMeta] = useState<{ incident_code: string; recovery_run_id: string } | null>(null);

  useEffect(() => {
    apiRequest<{ servers: SimServer[] }>("/api/simulation/state")
      .then((res) => {
        setServers(res.servers);
        if (res.servers.length > 0) setSelectedServerId(res.servers[0].id);
      })
      .catch(() => {});
  }, []);

  const runSimulation = async () => {
    setRunning(true);
    setCompletedMeta(null);
    setActiveStageIdx(0);

    try {
      const res = await apiRequest<{
        incident_code: string;
        recovery_run_id: string;
        stages: SimStage[];
      }>("/api/simulation/execute", {
        method: "POST",
        body: JSON.stringify({ server_id: selectedServerId, failure_type: failureType }),
      });

      setStages(res.stages);

      // Animate through the 6 stages cleanly in sequence so the user watches detection -> recovery -> verification
      for (let i = 0; i < res.stages.length; i++) {
        setActiveStageIdx(i);
        await new Promise((r) => setTimeout(r, 850));
      }
      setActiveStageIdx(res.stages.length);
      setCompletedMeta({ incident_code: res.incident_code, recovery_run_id: res.recovery_run_id });
      toast("Simulation drill completed", {
        description: `${res.incident_code} auto-recovered via ${res.recovery_run_id} (Simulated)`,
        type: "success",
      });
    } catch (err) {
      toast("Simulation error", { description: err instanceof Error ? err.message : "", type: "error" });
      setActiveStageIdx(-1);
    } finally {
      setRunning(false);
    }
  };

  const resetLab = () => {
    setActiveStageIdx(-1);
    setCompletedMeta(null);
    setStages(DEFAULT_STAGES);
  };

  const progressPct =
    activeStageIdx < 0 ? 0 : Math.min(100, Math.round(((activeStageIdx + 1) / stages.length) * 100));

  const currentStage = activeStageIdx >= 0 && activeStageIdx < stages.length ? stages[activeStageIdx] : null;
  const apacheHealthy = activeStageIdx < 1 || activeStageIdx >= 4;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <FlaskConical className="h-6 w-6 text-blue-500 shrink-0" />
          <div>
            <div className="text-sm font-bold text-blue-600 dark:text-blue-300">
              Failure Drill &amp; Auto-Recovery Testing
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Trigger a controlled fault scenario to test detection, incident creation, Ansible recovery execution, and verification logs.
            </p>
          </div>
        </div>
        <DemoBanner variant="docker" label="CONTROLLED FAULT DRILL" />
      </div>

      {/* Controls */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">Target Apache Node</label>
            <select
              value={selectedServerId}
              onChange={(e) => setSelectedServerId(Number(e.target.value))}
              disabled={running}
              className="h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-mono"
            >
              {servers.map((s) => (
                <option key={s.id} value={s.id}>{s.hostname} ({s.ip_address})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">Failure Scenario</label>
            <select
              value={failureType}
              onChange={(e) => setFailureType(e.target.value)}
              disabled={running}
              className="h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
            >
              <option value="apache_stop">Apache2 Service Stop (SIGTERM)</option>
              <option value="high_cpu">Worker Saturation &amp; Latency Spike</option>
              <option value="http_503">HTTP 503 Service Unavailable</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={resetLab} disabled={running}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
          {user?.role === "admin" ? (
            <Button size="md" onClick={runSimulation} disabled={running}>
              <Play className="h-4 w-4" /> {running ? "Simulating Recovery Loop..." : "Start Failure & Recovery Drill"}
            </Button>
          ) : (
            <Badge variant="warning">Admin role required to launch simulation</Badge>
          )}
        </div>
      </Card>

      {/* Live Visual State Cards + Progress Bar */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${apacheHealthy ? "bg-emerald-500/15 text-emerald-500" : "bg-rose-500/15 text-rose-500"}`}>
              <Server className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-slate-400">Apache2 Service State</div>
              <div className={`text-lg font-bold font-mono ${apacheHealthy ? "text-emerald-500" : "text-rose-500"}`}>
                {apacheHealthy ? "ACTIVE (HTTP 200)" : "CRITICAL (STOPPED)"}
              </div>
            </div>
          </div>
          <Badge variant={apacheHealthy ? "success" : "danger"}>{apacheHealthy ? "HEALTHY" : "FAILED"}</Badge>
        </Card>

        <Card className="p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/15 text-blue-500">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-slate-400">Nagios Event Handler</div>
              <div className="text-sm font-bold font-mono">
                {activeStageIdx === 2
                  ? "HARD CRITICAL → TRIGGERED"
                  : activeStageIdx === 3
                  ? "ANSIBLE RUNNING"
                  : activeStageIdx >= 5
                  ? "RECOVERY VERIFIED"
                  : "MONITORING (60s)"}
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-slate-400 uppercase font-semibold">Drill Progress</span>
            <span className="font-mono font-bold text-emerald-500">{progressPct}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <motion.div
              className="h-full bg-gradient-to-r from-emerald-500 via-blue-500 to-purple-500"
              initial={{ width: 0 }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.35 }}
            />
          </div>
          {completedMeta && (
            <div className="mt-2 text-[11px] font-mono text-emerald-500">
              Logged: {completedMeta.incident_code} → {completedMeta.recovery_run_id}
            </div>
          )}
        </Card>
      </div>

      {/* 6-Stage Animated Incident Timeline */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {stages.map((st, idx) => {
          const isDone = activeStageIdx > idx;
          const isCurrent = activeStageIdx === idx;
          return (
            <motion.div
              key={st.stage}
              animate={{ scale: isCurrent ? 1.015 : 1 }}
              className={`rounded-2xl border p-4 transition-all ${
                isDone
                  ? "border-emerald-500/40 bg-emerald-500/5"
                  : isCurrent
                  ? "border-blue-500 bg-blue-500/10 shadow-lg shadow-blue-500/10"
                  : "border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] opacity-75"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-xs font-bold text-slate-400">STAGE 0{st.stage}</span>
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                ) : isCurrent ? (
                  <Wrench className="h-4 w-4 text-blue-400 animate-spin" />
                ) : (
                  <AlertOctagon className="h-4 w-4 text-slate-500" />
                )}
              </div>
              <div className="font-semibold text-sm">{st.title}</div>
              <div className="text-[11px] text-purple-400 font-medium mb-2">{st.tool}</div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{st.detail}</p>
            </motion.div>
          );
        })}
      </div>

      {/* Animated Simulated Console Transcript */}
      <Card className="p-5 bg-slate-950 border-slate-800 text-slate-200">
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
          <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
            <Terminal className="h-4 w-4" />
            <span>SIMULATED EXECUTION TRANSCRIPT (NO LIVE INFRASTRUCTURE)</span>
          </div>
          {currentStage && <Badge variant="info">Running Stage {currentStage.stage}/6</Badge>}
        </div>
        <div className="space-y-1.5 font-mono text-xs min-h-[120px]">
          {activeStageIdx < 0 ? (
            <div className="text-slate-500">
              Click &ldquo;Start Failure &amp; Recovery Drill&rdquo; to execute the 6-stage Nagios → Ansible simulated recovery lifecycle.
            </div>
          ) : (
            stages.slice(0, Math.min(activeStageIdx + 1, stages.length)).map((s) => (
              <div key={s.stage} className={s.key === "failure" || s.key === "detection" ? "text-amber-300" : "text-emerald-400"}>
                <span className="text-slate-500">[Stage {s.stage}]</span> {s.terminal}
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
