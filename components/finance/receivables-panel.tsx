"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, CalendarClock } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useDbStatus } from "@/lib/use-db-status";
import { useI18n } from "@/lib/i18n/provider";
import { useAuth } from "@/lib/auth-client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { daysUntil, remainingAmount } from "@/lib/feed";
import { currency, dateLabel, errorMessage, num, numberLabel } from "@/lib/utils";

type Row = Record<string, unknown>;
const toneFor = (state: string) => (state === "paid" ? "green" : state === "partial" ? "amber" : state === "overdue" ? "red" : "slate");

export function ReceivablesPanel({ refreshKey = 0, onMutate }: { refreshKey?: number; onMutate?: () => void | Promise<void> }) {
  const configured = useDbStatus();
  const { t, locale } = useI18n();
  const { canEdit } = useAuth();
  const numberLocale = locale === "id" ? "id-ID" : "en-US";
  const [rows, setRows] = useState<Array<{ row: Row; table: "sales" | "harvest_sales" | "harvests"; total: number; label: string }>>([]);
  const [partners, setPartners] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<{ row: Row; table: "sales" | "harvest_sales" | "harvests"; total: number } | null>(null);
  const [amount, setAmount] = useState("");

  const load = useCallback(async () => {
    if (configured !== true) return;
    try {
      const [sales, harvestSales, harvests, partnerRows] = await Promise.all([
        apiFetch<Row[]>("/api/data/sales"),
        apiFetch<Row[]>("/api/data/harvest_sales"),
        apiFetch<Row[]>("/api/data/harvests"),
        apiFetch<Row[]>("/api/data/partners"),
      ]);
      const mapped = [
        ...sales.map((r) => ({ row: r, table: "sales" as const, total: num(r.net_amount ?? r.gross_amount), label: String(r.product ?? "Sales") })),
        ...harvestSales.map((r) => ({ row: r, table: "harvest_sales" as const, total: num(r.quantity) * num(r.price_per_kg), label: "Panen (sales)" })),
        ...harvests.map((r) => ({ row: r, table: "harvests" as const, total: num(r.net_amount), label: "Panen" })),
      ].filter((x) => String(x.row.payment_term) === "tempo" && remainingAmount(x.total, x.row.paid_amount) > 0)
       .sort((a, b) => String(a.row.due_date ?? "").localeCompare(String(b.row.due_date ?? "")));
      setRows(mapped);
      setPartners(partnerRows);
    } catch (cause) { setError(errorMessage(cause)); }
  }, [configured]);

  useEffect(() => { void load(); }, [load, refreshKey]);

  const summary = rows.reduce((acc, x) => {
    const rem = remainingAmount(x.total, x.row.paid_amount); const due = daysUntil(x.row.due_date);
    acc.total += rem; if (due !== null && due < 0) acc.overdue += rem; if (due !== null && due >= 0 && due <= 7) acc.dueSoon += rem; return acc;
  }, { total: 0, overdue: 0, dueSoon: 0 });

  async function receive() {
    if (!target) return;
    const payAmt = Math.max(0, num(amount));
    const paid = Math.min(target.total, num(target.row.paid_amount) + payAmt);
    const status = paid <= 0 ? "unpaid" : paid >= target.total ? "paid" : "partial";
    try {
      await apiFetch(`/api/data/${target.table}`, { method: "PATCH", body: JSON.stringify({ id: target.row.id, paid_amount: paid, payment_status: status }) });
      setTarget(null); setAmount(""); await load(); await onMutate?.();
    } catch (cause) { setError(errorMessage(cause)); }
  }

  if (configured !== true) return null;
  return (
    <Card title={t("finance.receivables")}>
      {error && <p className="mb-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/50"><p className="text-[11px] text-slate-500">{t("finance.totalReceivable")}</p><p className="mt-0.5 text-sm font-bold">{currency(summary.total, numberLocale)}</p></div>
        <div className="rounded-lg bg-amber-50 p-2.5 dark:bg-amber-500/10"><p className="text-[11px] text-amber-700 dark:text-amber-300">{t("finance.dueSoon")}</p><p className="mt-0.5 text-sm font-bold text-amber-700 dark:text-amber-300">{currency(summary.dueSoon, numberLocale)}</p></div>
        <div className="rounded-lg bg-red-50 p-2.5 dark:bg-red-500/10"><p className="text-[11px] text-red-700 dark:text-red-300">{t("finance.overdueAmount")}</p><p className="mt-0.5 text-sm font-bold text-red-700 dark:text-red-300">{currency(summary.overdue, numberLocale)}</p></div>
      </div>
      {rows.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">{t("finance.noData")}</p> : (
        <div className="space-y-2">
          {rows.map((x) => {
            const rem = remainingAmount(x.total, x.row.paid_amount); const due = daysUntil(x.row.due_date);
            const state = rem <= 0 ? "paid" : (due !== null && due < 0 ? "overdue" : (num(x.row.paid_amount) > 0 ? "partial" : "unpaid"));
            const partner = partners.find((p) => p.id === x.row.buyer_id)?.name as string | undefined;
            return (
              <div key={`${x.table}-${String(x.row.id)}`} className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0"><p className="truncate text-sm font-medium">{x.label}{partner ? ` · ${partner}` : ""}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500"><CalendarClock className="size-3.5" />{dateLabel(x.row.due_date, locale)} · {due !== null && due < 0 ? `${t("finance.overdueBy")} ${numberLabel(Math.abs(due), numberLocale)} ${t("common.days")}` : due === 0 ? t("finance.dueToday") : `${t("finance.dueIn")} ${numberLabel(due ?? 0, numberLocale)} ${t("common.days")}`}</p></div>
                  <div className="flex items-center gap-2"><Badge tone={toneFor(state)}>{t(`options.${state}`)}</Badge><span className="text-sm font-semibold">{currency(rem, numberLocale)}</span>{canEdit && <Button variant="secondary" size="sm" onClick={() => { setTarget(x); setAmount(String(rem)); }}><Banknote className="size-4" />{t("common.receive")}</Button>}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Modal open={!!target} title={t("common.receive")} onClose={() => setTarget(null)} footer={<><Button variant="secondary" onClick={() => setTarget(null)}>{t("common.cancel")}</Button><Button onClick={() => void receive()}>{t("common.save")}</Button></>}>
        <Input type="number" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <p className="mt-2 text-xs text-slate-500">{t("finance.remaining")}: {currency(target ? remainingAmount(target.total, target.row.paid_amount) : 0, numberLocale)}</p>
      </Modal>
    </Card>
  );
}
