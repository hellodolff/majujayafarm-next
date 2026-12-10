"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, ChevronDown, LogOut, Menu, Search } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { useAuth } from "@/lib/auth-client";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { cn } from "@/lib/utils";

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { locale, setLocale, t } = useI18n();
  const { user, signOut } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const displayName = user?.username ?? "admin";

  async function logout() {
    setBusy(true);
    try {
      await signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-slate-200 bg-white/90 px-3 text-slate-700 backdrop-blur sm:h-16 sm:gap-3 sm:px-4 dark:border-slate-800 dark:bg-[#080f1d]/90 dark:text-slate-200">
      <button
        onClick={onMenu}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        aria-label={t("dashboard.menu")}
      >
        <Menu className="size-4" />
      </button>

      <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 lg:flex dark:border-slate-800 dark:bg-slate-900/80">
        <Search className="size-3.5" />
        <span className="max-w-44 truncate">{t("dashboard.searchFeature")}</span>
      </div>

      <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
        <span className="hidden items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 md:inline-flex dark:bg-brand-500/15 dark:text-brand-400">
          <span className="size-1.5 rounded-full bg-brand-500 dark:bg-brand-400" />
          {t("dashboard.live")}
        </span>
        <div className="flex shrink-0 rounded-lg border border-slate-200 p-0.5 text-[11px] dark:border-slate-700">
          {(["id", "en"] as const).map((code) => (
            <button
              key={code}
              onClick={() => setLocale(code)}
              className={cn(
                "rounded-md px-1.5 py-1 font-medium uppercase transition sm:px-2",
                locale === code
                  ? "bg-brand-600 text-white"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
              )}
            >
              {code}
            </button>
          ))}
        </div>
        <ThemeToggle />
        <button
          aria-label="Notifications"
          className="relative hidden size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 sm:grid dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <Bell className="size-4" />
          <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-brand-500" />
        </button>
        <div className="flex min-w-0 items-center gap-2 border-l border-slate-200 pl-2 sm:pl-3 dark:border-slate-800">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">
            {displayName.charAt(0).toUpperCase()}
          </span>
          <div className="hidden min-w-0 text-left sm:block">
            <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
              {displayName}
            </p>
            <p className="text-[10px] text-slate-500">
              {t(user?.role === "viewer" ? "dashboard.viewer" : "dashboard.administrator")}
            </p>
          </div>
          <ChevronDown className="hidden size-3 text-slate-400 sm:block" />
        </div>
        <button
          onClick={() => void logout()}
          disabled={busy}
          aria-label={t("common.logout")}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-red-500 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-red-400"
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </header>
  );
}
