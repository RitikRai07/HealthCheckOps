import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cloud,
  Eye,
  FlaskConical,
  Layers,
  Lock,
  Moon,
  Play,
  Server,
  ShieldAlert,
  Sun,
  Wrench,
  Zap,
} from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BrandLogo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { TechLogo } from "@/components/ui/TechLogos";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";

const HERO_BASE_SERIES = [
  { t: "10:00", cpu: 28, http: 34 },
  { t: "10:05", cpu: 31, http: 36 },
  { t: "10:10", cpu: 30, http: 35 },
  { t: "10:15", cpu: 34, http: 38 },
  { t: "10:20", cpu: 29, http: 33 },
  { t: "10:25", cpu: 33, http: 37 },
];

const HERO_RECOVERY_SERIES = [
  { t: "10:00", cpu: 30, http: 35 },
  { t: "10:05", cpu: 32, http: 38 },
  { t: "10:10", cpu: 89, http: 850 },
  { t: "10:15", cpu: 64, http: 420 },
  { t: "10:20", cpu: 36, http: 41 },
  { t: "10:25", cpu: 31, http: 34 },
];

const ARCH_NODES = [
  {
    id: "terraform",
    title: "AWS Cloud + Terraform",
    subtitle: "EC2, VPC, Subnets & Security Groups",
    color: "from-amber-500/20 to-orange-500/10 border-amber-500/40 text-amber-400",
    icon: Cloud,
    summary:
      "Terraform declaratively provisions the AWS VPC, public subnets, security groups, and Ubuntu 24.04 LTS EC2 instances for both the controller and managed web servers (Phase 2 AWS deployment).",
    specs: ["hcl_version >= 1.9", "ap-south-1 VPC 10.24.0.0/16", "State-managed EC2 nodes"],
  },
  {
    id: "puppet",
    title: "Puppet Server + Agent",
    subtitle: "Configuration Management",
    color: "from-purple-500/20 to-violet-500/10 border-purple-500/40 text-purple-400",
    icon: Layers,
    summary:
      "Puppet Server enforces desired state across all managed Ubuntu nodes via reusable classes and manifests—guaranteeing Apache2, OpenSSH, NRPE plugins, and restricted service accounts stay drift-free.",
    specs: ["role::web_server", "profile::nagios_nrpe", "30m drift convergence"],
  },
  {
    id: "ubuntu",
    title: "Ubuntu Managed Server",
    subtitle: "Apache, SSH, Web Application",
    color: "from-blue-500/20 to-cyan-500/10 border-blue-500/40 text-blue-400",
    icon: Server,
    summary:
      "Ubuntu 24.04 LTS nodes host the Apache HTTP web application and OpenSSH daemon, exposing health endpoints (/healthz) and NRPE telemetry to the central Nagios controller.",
    specs: ["Ubuntu 24.04 LTS", "Apache2 + mod_status", "OpenSSH 9.6p1"],
  },
  {
    id: "nagios",
    title: "Nagios Core Monitoring",
    subtitle: "CPU, RAM, Disk, HTTP & SSH",
    color: "from-amber-500/20 to-yellow-500/10 border-amber-500/40 text-amber-300",
    icon: Activity,
    summary:
      "Nagios Core continuously probes host availability, HTTP status, SSH handshakes, CPU load, memory, and disk usage. On HARD CRITICAL, it triggers a strictly controlled event-handler.",
    specs: ["check_http & check_ssh", "NRPE + custom Python plugin", "Event-handler boundary"],
  },
  {
    id: "ansible",
    title: "Ansible Auto Recovery",
    subtitle: "Restart, Verify & Log",
    color: "from-emerald-500/20 to-teal-500/10 border-emerald-500/40 text-emerald-400",
    icon: Wrench,
    summary:
      "Invoked only via restricted Nagios event-handler with dedicated credentials. Executes allowlisted recovery playbooks (such as recover_apache.yml), verifies HTTP 200 recovery, and logs execution results.",
    specs: ["Allowlisted playbooks only", "apache2ctl configtest", "Post-recovery Nagios verify"],
  },
];

const WORKFLOW_STEPS = [
  { step: "1. Provision", tool: "Terraform", desc: "Creates AWS VPC, security groups & EC2 nodes", accent: "border-blue-500/40 bg-blue-500/10 text-blue-400" },
  { step: "2. Configure", tool: "Puppet", desc: "Applies Apache, SSH & NRPE desired state", accent: "border-purple-500/40 bg-purple-500/10 text-purple-400" },
  { step: "3. Monitor", tool: "Nagios Core", desc: "Continuously checks hosts & service health", accent: "border-amber-500/40 bg-amber-500/10 text-amber-400" },
  { step: "4. Detect", tool: "Event Handler", desc: "Identifies HARD CRITICAL service failure", accent: "border-rose-500/40 bg-rose-500/10 text-rose-400" },
  { step: "5. Recover", tool: "Ansible", desc: "Runs approved recovery playbook safely", accent: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400" },
  { step: "6. Verify", tool: "Nagios + Audit", desc: "Confirms service restoration & logs run", accent: "border-cyan-500/40 bg-cyan-500/10 text-cyan-400" },
];

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const [heroMode, setHeroMode] = useState<"baseline" | "recovery">("baseline");
  const [selectedArch, setSelectedArch] = useState("nagios");
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const activeNode = ARCH_NODES.find((n) => n.id === selectedArch) || ARCH_NODES[3];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#05070B] text-slate-900 dark:text-slate-100">
      {/* Sticky Animated Navbar */}
      <header
        className={`sticky top-0 z-40 transition-all duration-300 ${
          scrolled
            ? "bg-white/85 dark:bg-[#05070B]/85 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 shadow-sm"
            : "bg-transparent"
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/">
            <BrandLogo />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-emerald-500 transition-colors">Features</a>
            <a href="#stack" className="hover:text-emerald-500 transition-colors">DevOps Stack</a>
            <a href="#architecture" className="hover:text-emerald-500 transition-colors">Architecture</a>
            <a href="#workflow" className="hover:text-emerald-500 transition-colors">Workflow</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {user ? (
              <Link to="/dashboard">
                <Button size="sm">
                  Open Dashboard <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="outline" size="sm">Sign In</Button>
                </Link>
                <Link to="/register" className="hidden sm:inline-flex">
                  <Button size="sm">
                    Get Started <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden ops-grid-bg pt-12 pb-20 lg:pt-20 lg:pb-28">
        <div className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[760px] -translate-x-1/2 rounded-full bg-gradient-to-r from-emerald-500/15 via-blue-600/15 to-purple-600/15 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-6 space-y-6"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant="success">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live Host &amp; Container Monitoring
                </Badge>
                <DemoBanner variant="docker" label="DOCKER STACK • NAGIOS + PUPPET + ANSIBLE" />
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl leading-[1.08]">
                Monitor. Detect.{" "}
                <span className="bg-gradient-to-r from-emerald-400 via-blue-500 to-purple-500 bg-clip-text text-transparent">
                  Recover. Automatically.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                Built on <strong className="text-slate-800 dark:text-slate-200">Terraform</strong>,{" "}
                <strong className="text-slate-800 dark:text-slate-200">Puppet</strong>,{" "}
                <strong className="text-slate-800 dark:text-slate-200">Nagios Core</strong>, and{" "}
                <strong className="text-slate-800 dark:text-slate-200">Ansible</strong> to watch servers, catch outages early, and restart failed services without manual intervention.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link to={user ? "/dashboard" : "/register"}>
                  <Button size="lg">
                    Get Started <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/dashboard">
                  <Button variant="outline" size="lg">
                    <Eye className="h-4 w-4 text-blue-500" /> Open Console
                  </Button>
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-200/80 dark:border-slate-800/80 max-w-lg">
                <div>
                  <div className="text-xl font-bold font-mono text-emerald-500">1s Stream</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Live Telemetry Cadence</div>
                </div>
                <div>
                  <div className="text-xl font-bold font-mono text-blue-500">&lt; 10s</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Mean Time to Recover</div>
                </div>
                <div>
                  <div className="text-xl font-bold font-mono text-purple-500">4 Tools</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Unified DevOps Stack</div>
                </div>
              </div>
            </motion.div>

            {/* Interactive Hero Server Monitoring Visualization */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.1 }}
              className="lg:col-span-6"
            >
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0B101B]/95 p-5 shadow-2xl backdrop-blur-xl">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    <span className="font-mono text-xs font-semibold">hc-web-01 • ap-south-1a</span>
                    <Badge variant={heroMode === "baseline" ? "success" : "info"}>
                      {heroMode === "baseline" ? "Apache2 Active" : "Auto-Recovered (6.1s)"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
                    <button
                      onClick={() => setHeroMode("baseline")}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition ${
                        heroMode === "baseline"
                          ? "bg-white dark:bg-slate-800 text-emerald-500 shadow-sm"
                          : "text-slate-500 hover:text-slate-300"
                      }`}
                    >
                      Healthy State
                    </button>
                    <button
                      onClick={() => setHeroMode("recovery")}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition ${
                        heroMode === "recovery"
                          ? "bg-white dark:bg-slate-800 text-blue-400 shadow-sm"
                          : "text-slate-500 hover:text-slate-300"
                      }`}
                    >
                      Failure → Recovery
                    </button>
                  </div>
                </div>

                {/* Live Mini KPIs */}
                <div className="grid grid-cols-4 gap-2.5 my-4">
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400">CPU</div>
                    <div className="font-mono text-lg font-bold text-emerald-400">
                      {heroMode === "baseline" ? "31%" : "36%"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400">HTTP RTT</div>
                    <div className="font-mono text-lg font-bold text-blue-400">
                      {heroMode === "baseline" ? "34ms" : "38ms"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400">Nagios</div>
                    <div className="font-mono text-lg font-bold text-emerald-400">OK</div>
                  </div>
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400">Ansible</div>
                    <div className="font-mono text-lg font-bold text-purple-400">
                      {heroMode === "baseline" ? "Ready" : "1 Run"}
                    </div>
                  </div>
                </div>

                {/* Chart */}
                <div className="h-44 min-h-[176px] w-full">
                  <ResponsiveContainer width="100%" height={176}>
                    <AreaChart data={heroMode === "baseline" ? HERO_BASE_SERIES : HERO_RECOVERY_SERIES}>
                      <defs>
                        <linearGradient id="heroCpuGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="t" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis domain={[0, 100]} stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} width={32} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0B101B",
                          border: "1px solid rgba(148,163,184,0.2)",
                          borderRadius: "10px",
                          fontSize: "12px",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="cpu"
                        name="CPU %"
                        stroke="#10B981"
                        strokeWidth={2.5}
                        fill="url(#heroCpuGrad)"
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                {/* Terminal Event Strip */}
                <div className="mt-3 rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-slate-300 border border-slate-800">
                  {heroMode === "baseline" ? (
                    <div className="flex items-center justify-between">
                      <span className="text-emerald-400">check_http: HTTP/1.1 200 OK (8ms) • Puppet compliant</span>
                      <span className="text-emerald-500">LIVE</span>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="text-rose-400">[10:10] NAGIOS HARD CRITICAL: apache2 stopped on hc-web-01</div>
                      <div className="text-blue-400">[10:12] EVENT-HANDLER: invoking recover_apache.yml</div>
                      <div className="text-emerald-400">[10:16] VERIFIED: HTTP 200 OK restored (MTTR 6.1s)</div>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Project Features Section */}
      <section id="features" className="py-20 border-t border-slate-200/70 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <Badge variant="info">Core Capabilities</Badge>
            <h2 className="mt-3 text-3xl font-bold tracking-tight">Built for Zero-Touch Server Resilience</h2>
            <p className="mt-2 text-slate-600 dark:text-slate-400">
              Eliminate delayed failure detection, configuration drift, and manual service restarts with a strictly audited recovery pipeline.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Activity,
                title: "Continuous Nagios Probing",
                desc: "Tracks host availability, HTTP latency, SSH handshakes, CPU, RAM, and disk thresholds across every managed Ubuntu node.",
                color: "text-emerald-500 bg-emerald-500/10",
              },
              {
                icon: ShieldAlert,
                title: "Restricted Event-Handler Boundary",
                desc: "Nagios detects failures and invokes only pre-approved Ansible playbooks via dedicated least-privilege service credentials.",
                color: "text-amber-500 bg-amber-500/10",
              },
              {
                icon: Wrench,
                title: "Controlled Ansible Playbooks",
                desc: "Executes idempotent recovery tasks (configtest, systemctl restart, HTTP verification) and captures full audit transcripts.",
                color: "text-blue-500 bg-blue-500/10",
              },
              {
                icon: Layers,
                title: "Puppet Desired-State Enforcement",
                desc: "Maintains uniform packages, users, Apache configs, and NRPE plugins across fleets to eliminate manual config errors.",
                color: "text-purple-500 bg-purple-500/10",
              },
              {
                icon: FlaskConical,
                title: "Interactive Failure Simulation Lab",
                desc: "Demonstrate Apache failure, Nagios HARD CRITICAL detection, Ansible recovery, and post-recovery verification safely.",
                color: "text-cyan-500 bg-cyan-500/10",
              },
              {
                icon: Lock,
                title: "RBAC, Maintenance & CSV Audits",
                desc: "Role-based Admin and Viewer access, per-host maintenance windows, system logs, and one-click CSV operational reports.",
                color: "text-rose-500 bg-rose-500/10",
              },
            ].map((feat) => (
              <div
                key={feat.title}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0B101B] p-6 hover:border-blue-500/40 transition-colors"
              >
                <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${feat.color} mb-4`}>
                  <feat.icon className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold mb-2">{feat.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Technology Stack Section */}
      <section id="stack" className="py-20 bg-slate-100/70 dark:bg-[#080C14] border-t border-slate-200/70 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <Badge variant="purple">Core Stack</Badge>
            <h2 className="mt-3 text-3xl font-bold">Four DevOps Tools. One Control Plane.</h2>
            <p className="mt-2 text-slate-600 dark:text-slate-400">
              Clear separation across provisioning, desired-state configuration, monitoring, and automated recovery.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                name: "Terraform",
                role: "Infrastructure Provisioning",
                tag: "IaC",
                badge: "info" as const,
                points: ["AWS EC2 controller & web nodes", "VPC, subnet & routing tables", "Least-privilege security groups", "Declarative state management"],
              },
              {
                name: "Puppet",
                role: "Configuration Management",
                tag: "Catalog",
                badge: "purple" as const,
                points: ["Master-Agent catalog model", "Reusable Apache & SSH modules", "NRPE & custom plugin rollout", "Drift detection & correction"],
              },
              {
                name: "Nagios Core",
                role: "Continuous Monitoring",
                tag: "Probes",
                badge: "warning" as const,
                points: ["Host & service availability", "check_http, check_ssh, NRPE", "CPU, memory & disk alerts", "Restricted event-handler trigger"],
              },
              {
                name: "Ansible",
                role: "Automated Recovery",
                tag: "Runbooks",
                badge: "success" as const,
                points: ["Agentless SSH orchestration", "Allowlisted recovery playbooks", "Post-restart HTTP verification", "Full command execution logs"],
              },
            ].map((tool) => (
              <div
                key={tool.name}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <TechLogo name={tool.name} className="h-5 w-5" />
                    </div>
                    <Badge variant={tool.badge}>{tool.tag}</Badge>
                  </div>
                  <h3 className="text-xl font-bold">{tool.name}</h3>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-4">{tool.role}</p>
                  <ul className="space-y-2">
                    {tool.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Architecture Diagram */}
      <section id="architecture" className="py-20 border-t border-slate-200/70 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <Badge variant="success">Interactive System Blueprint</Badge>
              <h2 className="mt-3 text-3xl font-bold">High-Level Architecture</h2>
              <p className="mt-2 text-slate-600 dark:text-slate-400">
                Click any layer below to inspect how infrastructure, configuration, monitoring, and recovery interact.
              </p>
            </div>
            <DemoBanner variant="live" label="CLICK ANY LAYER TO INSPECT" />
          </div>

          <div className="grid gap-8 lg:grid-cols-12 items-start">
            <div className="lg:col-span-7 space-y-3">
              {ARCH_NODES.map((node, idx) => {
                const active = node.id === selectedArch;
                const Icon = node.icon;
                return (
                  <div key={node.id}>
                    <button
                      onClick={() => setSelectedArch(node.id)}
                      className={`w-full text-left rounded-2xl border p-4 transition-all flex items-center justify-between ${
                        active
                          ? `bg-gradient-to-r ${node.color} shadow-lg`
                          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] hover:border-slate-400 dark:hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900/80 text-white border border-slate-700">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="font-semibold text-base text-slate-900 dark:text-white">{node.title}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">{node.subtitle}</div>
                        </div>
                      </div>
                      <span className="font-mono text-xs text-slate-400">Layer 0{idx + 1}</span>
                    </button>
                    {idx < ARCH_NODES.length - 1 && (
                      <div className="flex justify-center py-1">
                        <div className="h-4 w-0.5 bg-gradient-to-b from-slate-400 to-emerald-500/60" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] p-6 sticky top-24">
              <div className="flex items-center gap-3 mb-4">
                <activeNode.icon className="h-6 w-6 text-emerald-500" />
                <div>
                  <h3 className="text-xl font-bold">{activeNode.title}</h3>
                  <p className="text-xs text-slate-400">{activeNode.subtitle}</p>
                </div>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
                {activeNode.summary}
              </p>
              <div className="space-y-2 mb-6">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Key Implementation Specs</div>
                {activeNode.specs.map((sp) => (
                  <div key={sp} className="flex items-center gap-2 rounded-lg bg-slate-100 dark:bg-slate-900 px-3 py-2 font-mono text-xs">
                    <Zap className="h-3.5 w-3.5 text-emerald-500" />
                    <span>{sp}</span>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-700 dark:text-amber-300">
                <strong>Responsibility Boundary:</strong> Nagios Core detects and reports failures; a restricted event-handler invokes only approved Ansible playbooks with dedicated credentials.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Automated Recovery Workflow */}
      <section id="workflow" className="py-20 bg-slate-100/70 dark:bg-[#080C14] border-t border-slate-200/70 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <Badge variant="success">Operational Workflow</Badge>
            <h2 className="mt-3 text-3xl font-bold">6-Stage Automated Recovery Loop</h2>
            <p className="mt-2 text-slate-600 dark:text-slate-400">
              Sequential, deterministic automation from provisioning to verified post-recovery health.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {WORKFLOW_STEPS.map((w) => (
              <div key={w.step} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] p-4 flex flex-col justify-between">
                <div>
                  <span className={`inline-block rounded-lg border px-2.5 py-1 text-xs font-semibold mb-3 ${w.accent}`}>
                    {w.step}
                  </span>
                  <div className="text-sm font-bold mb-1">{w.tool}</div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{w.desc}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Dashboard Preview Callout */}
          <div className="mt-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-r from-emerald-500/10 via-blue-600/10 to-purple-600/10 p-8 flex flex-col md:flex-row items-center justify-between gap-6">
            <div>
              <h3 className="text-2xl font-bold">Open the Live Operations Console</h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                Sign in as Admin or Viewer to inspect live 1s laptop and Docker telemetry, running containers, Puppet catalogs, Nagios alerts, and Ansible playbooks.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link to="/dashboard">
                <Button size="lg">
                  <Play className="h-4 w-4" /> Launch Dashboard
                </Button>
              </Link>
              <Link to="/dashboard/simulation">
                <Button variant="outline" size="lg">
                  <FlaskConical className="h-4 w-4 text-purple-400" /> Failure Simulation Lab
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="project" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#05070B] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-2 pb-10 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-3">
              <BrandLogo />
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-md">
                Automated server monitoring, container inspection, and self-healing workflow powered by Nagios Core, Puppet, Ansible, and Terraform.
              </p>
            </div>

            <div className="space-y-3 text-sm md:justify-self-end">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Quick Navigation</div>
              <div className="grid grid-cols-2 gap-2 text-slate-600 dark:text-slate-300">
                <Link to="/login" className="hover:text-emerald-500">Sign In</Link>
                <Link to="/register" className="hover:text-emerald-500">Create Account</Link>
                <Link to="/dashboard" className="hover:text-emerald-500">Overview</Link>
                <Link to="/dashboard/servers" className="hover:text-emerald-500">Servers</Link>
                <Link to="/dashboard/monitoring" className="hover:text-emerald-500">Live Monitoring</Link>
                <Link to="/dashboard/architecture" className="hover:text-emerald-500">Architecture</Link>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <span>© 2026 HealthCheckOps</span>
            <span>Dockerized Monitoring &amp; Automated Recovery Stack</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
