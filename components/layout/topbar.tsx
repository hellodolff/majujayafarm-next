"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Menu } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { useAuth } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { locale, setLocale, t } = useI18n();
  const { user, signOut } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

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
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
      <button onClick={onMenu} className="lg:hidden" aria-label="Open menu">
        <Menu className="size-5" />
      </button>
      <div className="ml-auto flex items-center gap-3">
        <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs">
          {(["id", "en"] as const).map((code) => (
            <button
              key={code}
              onClick={() => setLocale(code)}
              className={cn(
                "rounded-md px-2.5 py-1 font-medium uppercase transition",
                locale === code ? "bg-brand-600 text-white" : "text-slate-500",
              )}
            >
              {code}
            </button>
          ))}
        </div>
        {user?.email && <span className="hidden text-sm text-slate-500 sm:inline">{user.email}</span>}
        <Button variant="ghost" size="sm" onClick={() => void logout()} disabled={busy}>
          <LogOut className="size-4" />
          <span className="hidden sm:inline">{t("common.logout")}</span>
        </Button>
      </div>
    </header>
  );
}
