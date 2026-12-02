import React from "react";
import { cn } from "@/lib/utils";

export function Card({
  children,
  className,
  dashed = false,
}: {
  children: React.ReactNode;
  className?: string;
  dashed?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl transition-colors",
        dashed
          ? "ops-card-dashed"
          : "bg-white dark:bg-[#0B101B] border border-slate-200/80 dark:border-slate-800/80 shadow-sm",
        className
      )}
    >
      {children}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/60",
        className
      )}
    />
  );
}
