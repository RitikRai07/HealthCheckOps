import { useEffect, useState } from "react";
import { AlertTriangle, Bell, CheckCheck, Send } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/context/AuthContext";
import { useDashboardControls } from "@/context/DashboardContext";
import { useToast } from "@/context/ToastContext";
import { apiRequest } from "@/lib/api";
import { formatRelativeTime } from "@/lib/utils";
import type { NotificationItem } from "@/types";

export default function NotificationsPage() {
  const { user } = useAuth();
  const { refreshTick, triggerRefresh } = useDashboardControls();
  const { toast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [title, setTitle] = useState("Quick System Warning");
  const [message, setMessage] = useState("");
  const [targetHost, setTargetHost] = useState("HEEEE");
  const [severity, setSeverity] = useState<"warning" | "info" | "critical">("warning");
  const [sending, setSending] = useState(false);

  const load = () => {
    apiRequest<{ notifications: NotificationItem[] }>("/api/notifications")
      .then((res) => setItems(res.notifications))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [refreshTick]);

  const markRead = async (id: number) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: "POST" });
    load();
  };

  const markAllRead = async () => {
    await apiRequest("/api/notifications/read-all", { method: "POST" });
    load();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    try {
      await apiRequest("/api/warnings", {
        method: "POST",
        body: JSON.stringify({ title: title.trim(), message: message.trim(), severity, target_host: targetHost.trim() || "HEEEE" }),
      });
      toast("Warning alert sent", { type: "warning" });
      setMessage("");
      load();
      triggerRefresh();
    } catch (err) {
      toast("Failed to send warning", { description: err instanceof Error ? err.message : "", type: "error" });
    } finally {
      setSending(false);
    }
  };

  const visible = filter === "unread" ? items.filter((n) => !n.read) : items;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Notification Center</h1>
          <p className="text-xs text-slate-400 mt-1">
            Live Nagios alerts, Ansible recovery reports, and operator warning broadcasts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant={filter === "all" ? "secondary" : "outline"} onClick={() => setFilter("all")}>
            All
          </Button>
          <Button size="sm" variant={filter === "unread" ? "secondary" : "outline"} onClick={() => setFilter("unread")}>
            Unread
          </Button>
          <Button size="sm" variant="outline" onClick={markAllRead}>
            <CheckCheck className="h-3.5 w-3.5" /> Mark all read
          </Button>
        </div>
      </div>

      {user?.role === "admin" && (
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-500 mb-3">
            <AlertTriangle className="h-4 w-4" /> Send Quick Warning Alert
          </div>
          <form onSubmit={handleSend} className="grid gap-2.5 sm:grid-cols-12 items-end text-xs">
            <div className="sm:col-span-3">
              <label className="block text-slate-400 mb-1">Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-400 mb-1">Target</label>
              <input
                value={targetHost}
                onChange={(e) => setTargetHost(e.target.value)}
                className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-400 mb-1">Level</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as "warning" | "info" | "critical")}
                className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5"
              >
                <option value="warning">WARNING</option>
                <option value="critical">CRITICAL</option>
                <option value="info">INFO</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-slate-400 mb-1">Message</label>
              <input
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a brief warning..."
                className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3"
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" size="sm" className="w-full h-9" disabled={sending}>
                <Send className="h-3.5 w-3.5" /> {sending ? "Sending" : "Broadcast"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="space-y-3">
        {visible.map((n) => (
          <Card key={n.id} className={`p-4 flex items-start justify-between gap-4 ${n.read ? "opacity-70" : "border-blue-500/30"}`}>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge variant={n.severity === "success" ? "success" : n.severity === "warning" ? "warning" : n.severity === "critical" ? "danger" : "info"}>
                  {n.severity.toUpperCase()}
                </Badge>
                <span className="text-xs uppercase font-mono text-slate-400">{n.category}</span>
                {!n.read && <span className="h-2 w-2 rounded-full bg-blue-500" />}
              </div>
              <h3 className="text-sm font-semibold">{n.title}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{n.message}</p>
            </div>
            <div className="text-right shrink-0 space-y-2">
              <div className="text-[11px] text-slate-400">{formatRelativeTime(n.created_at)}</div>
              {!n.read && (
                <Button size="sm" variant="ghost" onClick={() => markRead(n.id)}>
                  Mark read
                </Button>
              )}
            </div>
          </Card>
        ))}

        {visible.length === 0 && (
          <Card className="p-10 text-center text-sm text-slate-400">
            <Bell className="h-8 w-8 mx-auto mb-2 text-slate-500" />
            No notifications to display.
          </Card>
        )}
      </div>
    </div>
  );
}
