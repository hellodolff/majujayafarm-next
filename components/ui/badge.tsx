import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "green" | "amber" | "red" | "blue" | "slate";

const tones: Record<Tone, string> = {
  green: "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400",
  amber: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  red: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  blue: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

export function Badge({
  children,
  tone = "slate",
}: {
  children: ReactNode;
  tone?: Tone;
}) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function statusTone(value: unknown): Tone {
  const text = String(value ?? "").toLowerCase();
  if (["active", "done", "recovered", "in", "sales"].includes(text)) return "green";
  if (["pending", "monitoring", "harvested", "vitamin"].includes(text)) return "amber";
  if (["treatment", "out", "death", "loss"].includes(text)) return "red";
  return "slate";
}
