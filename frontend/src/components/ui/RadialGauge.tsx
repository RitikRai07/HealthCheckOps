import { cn } from "@/lib/utils";

export function RadialGauge({
  value,
  max = 100,
  label,
  unit = "%",
  color = "#10B981",
  size = 96,
  sublabel,
}: {
  value: number;
  max?: number;
  label: string;
  unit?: string;
  color?: string;
  size?: number;
  sublabel?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const arcLength = circumference * 0.78;
  const dashOffset = arcLength - (arcLength * pct) / 100;

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="rotate-[130deg]">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-800"
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 0.6s ease" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
          <span className={cn("font-mono font-bold text-slate-900 dark:text-white", size >= 110 ? "text-xl" : "text-base")}>
            {value}
            <span className="text-[11px] font-normal text-slate-400 ml-0.5">{unit}</span>
          </span>
        </div>
      </div>
      <span className="text-xs font-medium text-slate-700 dark:text-slate-300 -mt-1">{label}</span>
      {sublabel && <span className="text-[10px] text-slate-400">{sublabel}</span>}
    </div>
  );
}
