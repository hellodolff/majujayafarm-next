import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "green" | "amber" | "red" | "blue" | "slate";

const tones: Record<Tone, string> = {
  green: "bg-brand-50 text-brand-700",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-700",
  blue: "bg-blue-50 text-blue-700",
  slate: "bg-slate-100 text-slate-600",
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
