import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn, numberLabel } from "@/lib/utils";

export function StatCard({
  label,
  value,
  sub,
  trend,
  icon: Icon,
  tone = "green",
}: {
  label: string;
  value: string;
  sub?: string;
  trend?: number;
  icon?: LucideIcon;
  tone?: "green" | "blue" | "amber" | "violet";
}) {
  const tones = {
    green: "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400",
    blue: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    violet: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-900 dark:bg-gradient-to-br dark:from-slate-900 dark:to-slate-900/60 dark:shadow-lg dark:shadow-black/20">
      <div className="flex items-start justify-between gap-2">
        {Icon ? (
          <span className={cn("grid size-9 place-items-center rounded-lg", tones[tone])}>
            <Icon className="size-[18px]" />
          </span>
        ) : (
          <span />
        )}
        {trend !== undefined && (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
              trend >= 0
                ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400"
                : "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
            )}
          >
            {trend >= 0 ? (
              <ArrowUpRight className="size-3" />
            ) : (
              <ArrowDownRight className="size-3" />
            )}
            {numberLabel(Math.abs(trend))}%
          </span>
        )}
      </div>
      <p className="mt-3 truncate text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-0.5 truncate text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
        {value}
      </p>
      {sub && <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-500">{sub}</p>}
    </div>
  );
}
