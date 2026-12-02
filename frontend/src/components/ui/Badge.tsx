import React from "react";
import { cn } from "@/lib/utils";

type BadgeVariant = "default" | "success" | "warning" | "danger" | "info" | "purple" | "outline";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700",
  success: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25",
  danger: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25",
  info: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25",
  purple: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/25",
  outline: "bg-transparent text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700",
};

export function Badge({
  children,
  variant = "default",
  className,
}: {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
        VARIANT_CLASSES[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
