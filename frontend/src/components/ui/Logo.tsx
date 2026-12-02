export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0B0F17] border border-slate-800 shadow-sm">
        <svg viewBox="0 0 64 64" className="h-7 w-7" fill="none" aria-hidden="true">
          <path
            d="M7 32C13.8 19.5 22.6 14.5 32 14.5C41.4 14.5 50.2 19.5 57 32"
            stroke="#EF4444"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M7 32C13.8 44.5 22.6 49.5 32 49.5C41.4 49.5 50.2 44.5 57 32"
            stroke="#10B981"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <circle cx="32" cy="32" r="10.5" fill="#FFFFFF" />
          <circle cx="32" cy="32" r="5.5" fill="#10B981" />
          <circle cx="32" cy="32" r="2.3" fill="#EF4444" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
            Health<span className="text-emerald-500">Check</span>Ops
          </span>
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 mt-0.5">
            Host &amp; Docker Monitor
          </span>
        </div>
      )}
    </div>
  );
}
