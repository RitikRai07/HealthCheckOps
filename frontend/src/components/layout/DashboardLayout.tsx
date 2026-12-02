import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  Cloud,
  FileText,
  FlaskConical,
  GitBranch,
  Layers,
  LayoutDashboard,
  LogOut,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  RefreshCw,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Sun,
  Terminal,
  User as UserIcon,
  Wrench,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/Logo";
import { Badge } from "@/components/ui/Badge";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { CommandPalette } from "./CommandPalette";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { RefreshRate, TimeRange, useDashboardControls } from "@/context/DashboardContext";
import { useToast } from "@/context/ToastContext";
import { apiRequest } from "@/lib/api";
import type { NotificationItem } from "@/types";

const NAV_GROUPS = [
  {
    label: "Core Monitoring",
    items: [
      { to: "/dashboard", label: "Overview", icon: LayoutDashboard, end: true },
      { to: "/dashboard/servers", label: "Servers", icon: Server },
      { to: "/dashboard/monitoring", label: "Live Monitoring", icon: Activity },
      { to: "/dashboard/services", label: "Service Health", icon: ShieldCheck },
    ],
  },
  {
    label: "Incident & Recovery",
    items: [
      { to: "/dashboard/incidents", label: "Incidents", icon: AlertTriangle },
      { to: "/dashboard/recovery", label: "Auto Recovery", icon: RefreshCw },
      { to: "/dashboard/simulation", label: "Failure Simulation Lab", icon: FlaskConical },
    ],
  },
  {
    label: "DevOps Stack",
    items: [
      { to: "/dashboard/terraform", label: "Terraform Infrastructure", icon: Cloud },
      { to: "/dashboard/puppet", label: "Puppet Configuration", icon: Layers },
      { to: "/dashboard/nagios", label: "Nagios Monitoring", icon: Terminal },
      { to: "/dashboard/ansible", label: "Ansible Automation", icon: Wrench },
    ],
  },
  {
    label: "Operations & System",
    items: [
      { to: "/dashboard/analytics", label: "Analytics and Reports", icon: BarChart3 },
      { to: "/dashboard/logs", label: "System Logs", icon: FileText },
      { to: "/dashboard/notifications", label: "Notifications", icon: Bell },
      { to: "/dashboard/architecture", label: "Architecture", icon: GitBranch },
      { to: "/dashboard/settings", label: "Settings", icon: Settings },
    ],
  },
];

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const {
    timeRange,
    setTimeRange,
    refreshInterval,
    setRefreshInterval,
    refreshTick,
    triggerRefresh,
    isFullscreen,
    toggleFullscreen,
  } = useDashboardControls();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [warnOpen, setWarnOpen] = useState(false);
  const [warnTitle, setWarnTitle] = useState("CPU / Memory Check");
  const [warnMessage, setWarnMessage] = useState("");
  const [warnSeverity, setWarnSeverity] = useState<"warning" | "info" | "critical">("warning");
  const [warnTarget, setWarnTarget] = useState("HEEEE");
  const [warnIncident, setWarnIncident] = useState(false);
  const [warnSending, setWarnSending] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [fleetHealth, setFleetHealth] = useState<{
    pct: number | null;
    mode: string;
    isLive: boolean;
    hasLaptop: boolean;
  }>({
    pct: null,
    mode: "simulated",
    isLive: false,
    hasLaptop: false,
  });

  const loadNotifications = () => {
    apiRequest<{ unread_count: number; notifications: NotificationItem[] }>("/api/notifications")
      .then((res) => {
        setNotifications(res.notifications);
        setUnreadCount(res.unread_count);
      })
      .catch(() => {});
    apiRequest<{
      runtime_mode?: string;
      data_mode?: string;
      has_laptop_host?: boolean;
      kpis: { system_health_pct: number };
    }>("/api/dashboard/overview?time_range=24h")
      .then((res) => {
        const dm = res.data_mode || "simulated";
        setFleetHealth({
          pct: res.kpis.system_health_pct,
          mode: res.runtime_mode === "docker" ? `DOCKER • ${dm.toUpperCase()}` : dm.toUpperCase(),
          isLive: dm === "live" || dm === "mixed",
          hasLaptop: Boolean(res.has_laptop_host),
        });
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadNotifications();
  }, [location.pathname]);

  useEffect(() => {
    if (refreshTick > 0 && (refreshInterval !== 1000 || refreshTick % 5 === 0)) {
      loadNotifications();
    }
  }, [refreshTick]);

  useEffect(() => {
    if (!refreshInterval) return;
    const timer = setInterval(() => {
      triggerRefresh();
    }, refreshInterval);
    return () => clearInterval(timer);
  }, [refreshInterval]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleMarkAllRead = async () => {
    await apiRequest("/api/notifications/read-all", { method: "POST" });
    loadNotifications();
  };

  const handleSendWarning = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!warnMessage.trim()) return;
    setWarnSending(true);
    try {
      const res = await apiRequest<{ incident_code?: string | null }>("/api/warnings", {
        method: "POST",
        body: JSON.stringify({
          title: warnTitle.trim() || "Operator Warning",
          message: warnMessage.trim(),
          severity: warnSeverity,
          target_host: warnTarget.trim() || "HEEEE",
          create_incident: warnIncident,
        }),
      });
      toast("Warning sent", {
        description: res.incident_code ? `Logged alert & incident ${res.incident_code}` : "Added to notifications & logs",
        type: warnSeverity === "critical" ? "error" : "warning",
      });
      setWarnMessage("");
      setWarnOpen(false);
      loadNotifications();
      triggerRefresh();
    } catch (err) {
      toast("Warning failed", { description: err instanceof Error ? err.message : "", type: "error" });
    } finally {
      setWarnSending(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className={`flex items-center ${collapsed ? "justify-center px-2" : "justify-between px-4"} h-16 border-b border-slate-200/80 dark:border-slate-800/80`}>
          <Link to="/" onClick={() => setMobileOpen(false)}>
            <BrandLogo compact={collapsed} />
          </Link>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-slate-400"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="p-3 space-y-5 overflow-y-auto max-h-[calc(100vh-13rem)]">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-all ${
                        isActive
                          ? "bg-gradient-to-r from-emerald-500/15 to-blue-600/10 text-emerald-500 border border-emerald-500/20 shadow-sm"
                          : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100"
                      } ${collapsed ? "justify-center px-2" : ""}`
                    }
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom System Health Card */}
      <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80">
        {!collapsed ? (
          <div className="rounded-xl border border-dashed border-emerald-500/30 bg-emerald-500/5 p-3">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-emerald-500">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              SYSTEM HEALTH ({fleetHealth.mode})
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
              {fleetHealth.pct !== null ? `${fleetHealth.pct}%` : "--"}
            </div>
            <div className="text-[11px] text-slate-400">
              {fleetHealth.mode === "LIVE" ? "Live Nagios check ratio" : "Computed from service checks"}
            </div>
          </div>
        ) : (
          <div className="flex justify-center">
            <span
              className="h-3 w-3 rounded-full bg-emerald-500 animate-pulse"
              title={`System Health ${fleetHealth.pct ?? "--"}% (${fleetHealth.mode})`}
            />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#05070B] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#080C14] transition-all duration-200 ${
          collapsed ? "w-[74px]" : "w-64"
        }`}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-white dark:bg-[#080C14] border-r border-slate-800 h-full">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 h-16 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#080C14]/85 backdrop-blur-xl px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              onClick={() => setPaletteOpen(true)}
              className="hidden sm:flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/80 px-3 py-1.5 text-xs text-slate-500 hover:border-blue-500/40 transition w-44 xl:w-56 justify-between whitespace-nowrap shrink-0"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" /> Search...
              </span>
              <kbd className="rounded bg-white dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] border border-slate-200 dark:border-slate-700 whitespace-nowrap shrink-0">
                Ctrl K
              </kbd>
            </button>

            <div className="hidden 2xl:block shrink-0 whitespace-nowrap">
              <DemoBanner
                variant={fleetHealth.isLive ? "live" : "docker"}
                label={
                  fleetHealth.isLive && fleetHealth.hasLaptop
                    ? "LIVE TELEMETRY • LAPTOP + DOCKER"
                    : fleetHealth.isLive
                    ? "LIVE DOCKER TELEMETRY"
                    : "LOCAL DOCKER + HOST TELEMETRY"
                }
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Time Range Filter */}
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value as TimeRange)}
              aria-label="Time range"
              className="hidden md:inline-flex h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-medium focus:outline-none cursor-pointer shrink-0"
            >
              <option value="15m">Last 15m</option>
              <option value="1h">Last 1h</option>
              <option value="6h">Last 6h</option>
              <option value="24h">Last 24h</option>
              <option value="7d">Last 7d</option>
            </select>

            {/* Auto Refresh */}
            <select
              value={refreshInterval}
              onChange={(e) => setRefreshInterval(Number(e.target.value) as RefreshRate)}
              aria-label="Auto refresh"
              className="hidden sm:inline-flex h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-medium focus:outline-none cursor-pointer shrink-0"
            >
              <option value={1000}>Auto: Live (1s)</option>
              <option value={2000}>Auto: 2s</option>
              <option value={5000}>Auto: 5s</option>
              <option value={15000}>Auto: 15s</option>
              <option value={30000}>Auto: 30s</option>
              <option value={0}>Auto: Off</option>
            </select>

            <button
              onClick={triggerRefresh}
              title="Refresh data"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className="h-4 w-4 text-emerald-500" />
            </button>

            {user?.role === "admin" && (
              <button
                onClick={() => setWarnOpen(true)}
                title="Send quick warning alert"
                className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 text-xs font-medium text-amber-500 hover:bg-amber-500/20 shrink-0 cursor-pointer"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Send Warning</span>
              </button>
            )}

            <button
              onClick={toggleFullscreen}
              title="Fullscreen monitoring mode"
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>

            <button
              onClick={toggleTheme}
              title="Toggle dark/light theme"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] shadow-2xl p-3 z-50">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-semibold">Notifications</span>
                    <button onClick={handleMarkAllRead} className="text-[11px] text-blue-500 hover:underline">
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                    {notifications.slice(0, 5).map((n) => (
                      <div key={n.id} className={`py-2.5 text-xs ${n.read ? "opacity-65" : ""}`}>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{n.title}</div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">{n.message}</div>
                      </div>
                    ))}
                  </div>
                  <Link
                    to="/dashboard/notifications"
                    onClick={() => setNotifOpen(false)}
                    className="mt-2 block text-center text-xs font-medium text-emerald-500 hover:underline pt-2 border-t border-slate-200 dark:border-slate-800"
                  >
                    Open Notification Center
                  </Link>
                </div>
              )}
            </div>

            {/* User Pill */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
              <Link
                to="/dashboard/settings"
                className="flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800/70"
              >
                <div
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-white"
                  style={{ backgroundColor: user?.avatar_color || "#10B981" }}
                >
                  {user?.full_name?.[0]?.toUpperCase() || <UserIcon className="h-4 w-4" />}
                </div>
                <div className="hidden md:block text-left leading-tight">
                  <div className="text-xs font-semibold max-w-[110px] truncate">{user?.full_name}</div>
                  <Badge variant={user?.role === "admin" ? "success" : "info"} className="px-1.5 py-0 text-[9px]">
                    {user?.role?.toUpperCase()}
                  </Badge>
                </div>
              </Link>
              <button
                onClick={handleLogout}
                title="Sign out"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0.6, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14 }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />

      {warnOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <h2 className="text-base font-bold">Send Quick Warning</h2>
              </div>
              <button onClick={() => setWarnOpen(false)} className="text-slate-400 hover:text-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSendWarning} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Warning Title</label>
                <input
                  required
                  value={warnTitle}
                  onChange={(e) => setWarnTitle(e.target.value)}
                  placeholder="e.g. High memory on laptop"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-400 mb-1">Severity</label>
                  <select
                    value={warnSeverity}
                    onChange={(e) => setWarnSeverity(e.target.value as "warning" | "info" | "critical")}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="warning">WARNING</option>
                    <option value="critical">CRITICAL</option>
                    <option value="info">INFO</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Target Host / Container</label>
                  <input
                    value={warnTarget}
                    onChange={(e) => setWarnTarget(e.target.value)}
                    placeholder="HEEEE / managed-node"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Message</label>
                <textarea
                  required
                  rows={3}
                  value={warnMessage}
                  onChange={(e) => setWarnMessage(e.target.value)}
                  placeholder="Short warning note for operators..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={warnIncident}
                  onChange={(e) => setWarnIncident(e.target.checked)}
                  className="rounded border-slate-700"
                />
                <span>Also open an incident ticket on Incidents board</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWarnOpen(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={warnSending}
                  className="rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold px-4 py-2 text-xs"
                >
                  {warnSending ? "Sending..." : "Send Warning"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
