import { useEffect, useState } from "react";
import { Save, ShieldCheck, User as UserIcon, Wrench } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { apiRequest } from "@/lib/api";
import type { ServerNode } from "@/types";

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();

  const [fullName, setFullName] = useState(user?.full_name || "");
  const [avatarColor, setAvatarColor] = useState(user?.avatar_color || "#10B981");
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [servers, setServers] = useState<ServerNode[]>([]);

  const loadAll = () => {
    apiRequest<{ settings: Record<string, string> }>("/api/settings")
      .then((res) => setSettings(res.settings))
      .catch(() => {});
    apiRequest<{ servers: ServerNode[] }>("/api/servers")
      .then((res) => setServers(res.servers))
      .catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/api/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ full_name: fullName, avatar_color: avatarColor }),
      });
      await refreshUser();
      toast("Profile updated", { type: "success" });
    } catch (err) {
      toast("Failed", { description: err instanceof Error ? err.message : "", type: "error" });
    }
  };

  const savePlatformSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ settings }),
      });
      toast("Platform settings saved", { type: "success" });
    } catch (err) {
      toast("Save failed", { description: err instanceof Error ? err.message : "", type: "error" });
    }
  };

  const toggleMaint = async (srv: ServerNode) => {
    try {
      await apiRequest(`/api/servers/${srv.id}/maintenance`, {
        method: "POST",
        body: JSON.stringify({ enabled: !srv.maintenance_mode, reason: "Updated from Maintenance Console" }),
      });
      toast(`Maintenance ${!srv.maintenance_mode ? "enabled" : "disabled"} for ${srv.hostname}`, { type: "info" });
      loadAll();
    } catch (err) {
      toast("Action failed", { description: err instanceof Error ? err.message : "", type: "error" });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings, Profile &amp; Maintenance</h1>
        <p className="text-xs text-slate-400 mt-1">
          Manage your user profile, Nagios/Ansible platform thresholds, and server maintenance windows.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* User Profile */}
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <UserIcon className="h-4 w-4 text-blue-500" />
            <h2 className="text-base font-semibold">User Profile</h2>
            <Badge variant={user?.role === "admin" ? "success" : "info"}>{user?.role?.toUpperCase()}</Badge>
          </div>
          <form onSubmit={saveProfile} className="space-y-4 text-sm">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Email</label>
              <input
                disabled
                value={user?.email || ""}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 px-3 py-2 text-sm opacity-70"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Display Name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Avatar Accent</label>
              <div className="flex gap-2">
                {["#10B981", "#3B82F6", "#8B5CF6", "#F59E0B", "#EC4899"].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAvatarColor(c)}
                    className={`h-8 w-8 rounded-lg border-2 ${avatarColor === c ? "border-white scale-105" : "border-transparent"}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <Button type="submit" size="sm">
              <Save className="h-3.5 w-3.5" /> Save Profile
            </Button>
          </form>
        </Card>

        {/* Platform Configuration */}
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            <h2 className="text-base font-semibold">Control Plane Settings</h2>
          </div>
          <form onSubmit={savePlatformSettings} className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Nagios Interval (sec)</label>
                <input
                  value={settings.nagios_check_interval_sec || "60"}
                  onChange={(e) => setSettings({ ...settings, nagios_check_interval_sec: e.target.value })}
                  disabled={user?.role !== "admin"}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Max Soft Retries</label>
                <input
                  value={settings.max_retry_attempts || "3"}
                  onChange={(e) => setSettings({ ...settings, max_retry_attempts: e.target.value })}
                  disabled={user?.role !== "admin"}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Alert Notification Email</label>
              <input
                value={settings.alert_email || ""}
                onChange={(e) => setSettings({ ...settings, alert_email: e.target.value })}
                disabled={user?.role !== "admin"}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Recovery Approval Mode</label>
              <select
                value={settings.recovery_approval_mode || "auto"}
                onChange={(e) => setSettings({ ...settings, recovery_approval_mode: e.target.value })}
                disabled={user?.role !== "admin"}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="auto">Auto (Execute immediately within cooldown/retry guardrails)</option>
                <option value="manual">Manual Approval (Queue PENDING_APPROVAL for Admin)</option>
              </select>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div>
                <div className="text-xs font-semibold">Automated Ansible Recovery</div>
                <div className="text-[11px] text-slate-400">Allow restricted Nagios event-handler triggers</div>
              </div>
              <button
                type="button"
                disabled={user?.role !== "admin"}
                onClick={() =>
                  setSettings({
                    ...settings,
                    auto_recovery_enabled: settings.auto_recovery_enabled === "true" ? "false" : "true",
                  })
                }
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  settings.auto_recovery_enabled === "true"
                    ? "bg-emerald-500/20 text-emerald-500"
                    : "bg-slate-700 text-slate-300"
                }`}
              >
                {settings.auto_recovery_enabled === "true" ? "ENABLED" : "DISABLED"}
              </button>
            </div>
            {user?.role === "admin" ? (
              <Button type="submit" size="sm">
                <Save className="h-3.5 w-3.5" /> Save Settings
              </Button>
            ) : (
              <Badge variant="warning">Viewer account: read-only settings</Badge>
            )}
          </form>
        </Card>
      </div>

      {/* Maintenance Mode Interface */}
      <Card className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <Wrench className="h-4 w-4 text-purple-500" />
          <h2 className="text-base font-semibold">Maintenance Mode Console</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {servers.map((srv) => (
            <div key={srv.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
              <div>
                <div className="font-mono text-sm font-bold">{srv.hostname}</div>
                <div className="text-xs text-slate-400">{srv.ip_address} • {srv.status}</div>
              </div>
              {user?.role === "admin" ? (
                <Button
                  size="sm"
                  variant={srv.maintenance_mode ? "primary" : "outline"}
                  onClick={() => toggleMaint(srv)}
                >
                  {srv.maintenance_mode ? "In Maintenance" : "Enable"}
                </Button>
              ) : (
                <Badge variant={srv.maintenance_mode ? "purple" : "outline"}>
                  {srv.maintenance_mode ? "MAINTENANCE" : "ACTIVE"}
                </Badge>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
