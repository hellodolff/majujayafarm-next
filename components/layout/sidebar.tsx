"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Boxes,
  Calculator,
  FileBarChart,
  HeartPulse,
  Layers,
  LayoutDashboard,
  Sprout,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/provider";
import { useAuth } from "@/lib/auth-client";

type Item = { href: string; labelKey: string; icon: LucideIcon };

const groups: Array<{ labelKey: string; items: Item[] }> = [
  {
    labelKey: "nav.main",
    items: [
      { href: "/dashboard", labelKey: "common.dashboard", icon: LayoutDashboard },
      { href: "/livestock-data", labelKey: "common.livestockData", icon: Layers },
    ],
  },
  {
    labelKey: "nav.operations",
    items: [
      { href: "/livestock-operations", labelKey: "common.livestockOperations", icon: Activity },
      { href: "/livestock-health", labelKey: "common.livestockHealth", icon: HeartPulse },
      { href: "/inventory", labelKey: "common.inventory", icon: Boxes },
    ],
  },
  {
    labelKey: "nav.business",
    items: [
      { href: "/finance", labelKey: "common.finance", icon: Wallet },
      { href: "/planning", labelKey: "common.planning", icon: Calculator },
      { href: "/report", labelKey: "common.report", icon: FileBarChart },
    ],
  },
];

export function Sidebar({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const { canEdit } = useAuth();
  // Viewers get operational menus only.
  const visibleGroups = canEdit
    ? groups
    : groups.filter((group) => group.labelKey !== "nav.business");

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white text-slate-700 shadow-xl transition-transform lg:translate-x-0 lg:shadow-none",
        "dark:border-slate-800 dark:bg-[#080f1d] dark:text-slate-200",
        open ? "translate-x-0" : "-translate-x-full",
      )}
    >
      <div className="flex h-14 items-center gap-2 border-b border-slate-200 px-4 sm:h-16 sm:px-5 dark:border-slate-800">
        <span className="grid size-9 place-items-center rounded-lg bg-brand-600 text-white">
          <Sprout className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-tight">MAJUJAYAFARM</p>
          <p className="truncate text-[10px] uppercase tracking-wider text-slate-500">smart farm system</p>
        </div>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {visibleGroups.map((group) => (
          <div key={group.labelKey}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold tracking-widest text-slate-400 dark:text-slate-500">
              {t(group.labelKey)}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition",
                      active
                        ? "bg-brand-50 font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-400"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="truncate">{t(item.labelKey)}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      <p className="border-t border-slate-200 px-5 py-3 text-[10px] text-slate-400 dark:border-slate-800 dark:text-slate-600">
        © 2026 Majujaya Farm
      </p>
    </aside>
  );
}
