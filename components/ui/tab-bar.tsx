"use client";

import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/provider";

export function TabBar({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ key: string; labelKey: string }>;
  active: string;
  onChange: (key: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          onClick={() => onChange(tab.key)}
          className={cn(
            "whitespace-nowrap px-3 py-2 text-sm transition",
            active === tab.key
              ? "border-b-2 border-brand-600 font-medium text-brand-700 dark:border-brand-500 dark:text-brand-400"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white",
          )}
        >
          {t(tab.labelKey)}
        </button>
      ))}
    </div>
  );
}
