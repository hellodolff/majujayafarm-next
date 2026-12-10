"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Sprout } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { useAuth } from "@/lib/auth-client";
import { useDbStatus } from "@/lib/use-db-status";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { ErrorBanner, SetupNotice } from "@/components/ui/states";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { cn, errorMessage } from "@/lib/utils";

export default function LoginPage() {
  const { t, locale, setLocale } = useI18n();
  const { signIn, signUp, user, loading } = useAuth();
  const dbConfigured = useDbStatus();
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace("/dashboard");
  }, [loading, user, router]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "in") await signIn(username, password);
      else await signUp(username, password);
      router.replace("/dashboard");
      router.refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative grid min-h-screen place-items-center bg-slate-100 p-4 transition-colors dark:bg-[#080f1d]">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-5 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-xl bg-brand-600 text-white">
            <Sprout className="size-6" />
          </span>
          <h1 className="mt-3 text-lg font-bold tracking-tight">{t("common.appName")}</h1>
          <p className="text-sm text-slate-500">{t("auth.subtitle")}</p>
        </div>

        {dbConfigured === false && <SetupNotice />}
        <form onSubmit={submit} className="card space-y-3 p-5 sm:p-6">
          <h2 className="text-base font-semibold">{t("auth.title")}</h2>
          {error && <ErrorBanner message={error} />}
          <div>
            <Label required>{t(mode === "in" ? "auth.usernameOrEmail" : "auth.username")}</Label>
            <Input
              required
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
            />
          </div>
          <div>
            <Label required>{t("common.password")}</Label>
            <Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "in" ? "current-password" : "new-password"} />
          </div>
          <Button type="submit" className="w-full" disabled={busy || dbConfigured !== true}>
            {t(mode === "in" ? "auth.signIn" : "auth.signUp")}
          </Button>
          {mode === "up" && (
            <p className="text-center text-[11px] text-slate-500">{t("auth.viewerHint")}</p>
          )}
          <button
            type="button"
            onClick={() => setMode(mode === "in" ? "up" : "in")}
            className="w-full text-center text-xs text-brand-700 hover:underline dark:text-brand-400"
          >
            {t(mode === "in" ? "auth.toggleSignUp" : "auth.toggleSignIn")}
          </button>
        </form>

        <div className="mt-4 flex justify-center gap-1 text-xs">
          {(["id", "en"] as const).map((code) => (
            <button
              key={code}
              onClick={() => setLocale(code)}
              className={cn(
                "rounded-md px-2.5 py-1 uppercase transition",
                locale === code
                  ? "bg-brand-600 text-white"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white",
              )}
            >
              {code}
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
