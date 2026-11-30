import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "green",
}: {
  label: string;
  value: string;
  icon?: LucideIcon;
  tone?: "green" | "blue" | "amber" | "violet";
}) {
  const tones = {
    green: "bg-brand-50 text-brand-700",
    blue: "bg-blue-50 text-blue-700",
    amber: "bg-amber-50 text-amber-700",
    violet: "bg-violet-50 text-violet-700",
  };
  return (
    <div className="card flex items-center gap-4 p-5">
      {Icon && (
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-lg", tones[tone])}>
          <Icon className="size-5" />
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-xs text-slate-500">{label}</p>
        <p className="mt-0.5 truncate text-lg font-semibold">{value}</p>
      </div>
    </div>
  );
}
