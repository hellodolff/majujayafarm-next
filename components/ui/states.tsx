import { AlertCircle, DatabaseZap, LoaderCircle } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";

export function Loading() {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
      <LoaderCircle className="size-4 animate-spin" />
      {t("common.loading")}
    </div>
  );
}

export function EmptyState({ message }: { message?: string }) {
  const { t } = useI18n();
  return (
    <div className="py-8 text-center text-sm text-slate-500">
      {message ?? t("common.noData")}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
      <AlertCircle className="size-4 shrink-0" />
      {message}
    </div>
  );
}

export function SetupNotice() {
  const { t } = useI18n();
  return (
    <div className="mb-4 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
      <DatabaseZap className="size-5 shrink-0" />
      <div>
        <p className="font-semibold">{t("common.setupTitle")}</p>
        <p className="mt-1">{t("common.setupText")}</p>
      </div>
    </div>
  );
}
