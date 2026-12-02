import { Activity, FlaskConical, Server } from "lucide-react";

export function DemoBanner({
  label = "SIMULATED TELEMETRY • PHASE 1 DEMO MODE",
  variant = "demo",
}: {
  label?: string;
  variant?: "demo" | "live" | "docker";
}) {
  if (variant === "live") {
    return (
      <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-300 leading-tight">
        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
        <Activity className="h-3.5 w-3.5 shrink-0" />
        <span className="break-words">{label}</span>
      </div>
    );
  }
  if (variant === "docker") {
    return (
      <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-blue-500/35 bg-blue-500/10 px-2.5 py-1 text-[11px] font-medium text-blue-600 dark:text-blue-300 leading-tight">
        <Server className="h-3.5 w-3.5 shrink-0" />
        <span className="break-words">{label}</span>
      </div>
    );
  }
  return (
    <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-600 dark:text-amber-300 leading-tight">
      <FlaskConical className="h-3.5 w-3.5 shrink-0" />
      <span className="break-words">{label}</span>
    </div>
  );
}
