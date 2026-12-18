"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, CalendarClock, CircleAlert } from "lucide-react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { useDbStatus } from "@/lib/use-db-status";
import { useI18n } from "@/lib/i18n/provider";
import { useAuth } from "@/lib/auth-client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { PaymentModal } from "@/components/feed/payment-modal";
import { daysUntil, paymentState, remainingAmount, tempoProgress } from "@/lib/feed";
import { currency, dateLabel, errorMessage, numberLabel, num } from "@/lib/utils";

type Row = Record<string, unknown>;
type Wallet = { id: string; name: string };
const toneFor = (state: string) => (state === "paid" ? "green" : state === "partial" ? "amber" : state === "overdue" ? "red" : "slate");

export function PayablesPanel({ refreshKey = 0, onMutate }: { refreshKey?: number; onMutate?: () => void | Promise<void> }) {
  const configured = useDbStatus();
  const { t, locale } = useI18n();
  const { canEdit } = useAuth();
  const numberLocale = locale === "id" ? "id-ID" : "en-US";
  const [purchases, setPurchases] = useState<Row[]>([]);
  const [expenses, setExpenses] = useState<Row[]>([]);
  const [partners, setPartners] = useState<Row[]>([]);
  const [items, setItems] = useState<Row[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [payable, setPayable] = useState<Row | null>(null);
  const [expenseTarget, setExpenseTarget] = useState<Row | null>(null);
  const [amount, setAmount] = useState("");

  const load = useCallback(async () => {
    if (configured !== true) return;
    try {
      const [purchaseRows, expenseRows, partnerRows, itemRows, walletRows] = await Promise.all([
        apiFetch<Row[]>("/api/data/feed_purchases"),
        apiFetch<Row[]>("/api/data/expenses"),
        apiFetch<Row[]>("/api/data/partners"),
        apiFetch<Row[]>("/api/data/inventory_items"),
        apiFetch<Wallet[]>("/api/data/wallets"),
      ]);
      setPurchases(purchaseRows.filter((row) => String(row.payment_term) === "tempo" && remainingAmount(row.total, row.paid_amount) > 0).sort((a, b) => String(a.due_date ?? "").localeCompare(String(b.due_date ?? ""))));
      setExpenses(expenseRows.filter((row) => String(row.payment_term) === "tempo" && remainingAmount(row.amount, row.paid_amount) > 0).sort((a, b) => String(a.due_date ?? "").localeCompare(String(b.due_date ?? ""))));
      setPartners(partnerRows);
      setItems(itemRows);
      setWallets(walletRows.map((row) => ({ id: row.id, name: row.name })));
    } catch (cause) { setError(errorMessage(cause)); }
  }, [configured]);

  useEffect(() => { void load(); }, [load, refreshKey]);

  const all = [
    ...purchases.map((r) => ({ kind: "feed" as const, row: r, total: r.total, paid: r.paid_amount })),
    ...expenses.map((r) => ({ kind: "expense" as const, row: r, total: r.amount, paid: r.paid_amount })),
  ];
  const summary = all.reduce<{ total: number; overdue: number; dueSoon: number }>((acc, x) => {
    const rem = remainingAmount(x.total, x.paid); const due = daysUntil(x.row.due_date);
    acc.total += rem; if (due !== null && due < 0) acc.overdue += rem; if (due !== null && due >= 0 && due <= 7) acc.dueSoon += rem; return acc;
  }, { total: 0, overdue: 0, dueSoon: 0 });

  async function payExpense() {
    if (!expenseTarget) return;
    const payAmt = Math.max(0, num(amount));
    const total = num(expenseTarget.amount); const paid = Math.min(total, num(expenseTarget.paid_amount) + payAmt);
    const status = paid <= 0 ? "unpaid" : paid >= total ? "paid" : "partial";
    try {
      await apiFetch("/api/data/expenses", { method: "PATCH", body: JSON.stringify({ id: expenseTarget.id, paid_amount: paid, payment_status: status }) });
      if (payAmt > 0) {
        const walletId = String(expenseTarget.wallet_id ?? wallets[0]?.id ?? "");
        await apiFetch("/api/data/financial_transactions", { method: "POST", body: JSON.stringify({ date: new Date().toISOString().slice(0,10), account: "cash", wallet_id: walletId || null, direction: "out", amount: payAmt, description: `Bayar hutang: ${String(expenseTarget.description || "pengeluaran")}`, source_table: "expenses", source_id: expenseTarget.id }) });
      }
      setExpenseTarget(null); setAmount(""); await load(); await onMutate?.();
    } catch (cause) { setError(errorMessage(cause)); }
  }

  if (configured !== true) return null;
  return (
    <Card title={t("finance.payables")} action={<Link href="/inventory" className="text-xs text-brand-700 hover:underline dark:text-brand-400">{t("sections.feedPurchases")} →</Link>}>
      {error && <p className="mb-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/50"><p className="text-[11px] text-slate-500">{t("finance.totalPayable")}</p><p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">{currency(summary.total, numberLocale)}</p></div>
        <div className="rounded-lg bg-amber-50 p-2.5 dark:bg-amber-500/10"><p className="text-[11px] text-amber-700 dark:text-amber-300">{t("finance.dueSoon")}</p><p className="mt-0.5 text-sm font-bold text-amber-700 dark:text-amber-300">{currency(summary.dueSoon, numberLocale)}</p></div>
        <div className="rounded-lg bg-red-50 p-2.5 dark:bg-red-500/10"><p className="text-[11px] text-red-700 dark:text-red-300">{t("finance.overdueAmount")}</p><p className="mt-0.5 text-sm font-bold text-red-700 dark:text-red-300">{currency(summary.overdue, numberLocale)}</p></div>
      </div>

      {all.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">{t("finance.noData")}</p> : (
        <div className="space-y-2">
          {purchases.map((row) => {
            const state = paymentState(row); const due = daysUntil(row.due_date); const remaining = remainingAmount(row.total, row.paid_amount);
            const partner = partners.find((p) => p.id === row.supplier_id)?.name as string | undefined;
            const item = items.find((i) => i.id === row.item_id)?.name as string | undefined;
            const progress = tempoProgress(row.date, row.due_date);
            return (
              <div key={`p-${String(row.id)}`} className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0"><p className="truncate text-sm font-medium text-slate-900 dark:text-white">{item ?? t("fields.item")}{partner ? ` · ${partner}` : ""}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500"><CalendarClock className="size-3.5" />{dateLabel(row.due_date, locale)}<span>·</span>{state === "overdue" && due !== null ? <span className="text-red-600 dark:text-red-400">{t("finance.overdueBy")} {numberLabel(Math.abs(due), numberLocale)} {t("common.days")}</span> : due === 0 ? <span className="text-amber-600 dark:text-amber-400">{t("finance.dueToday")}</span> : <span>{t("finance.dueIn")} {numberLabel(due ?? 0, numberLocale)} {t("common.days")}</span>}</p></div>
                  <div className="flex items-center gap-2"><Badge tone={toneFor(state)}>{t(`options.${state}`)}</Badge><span className="text-sm font-semibold text-slate-900 dark:text-white">{currency(remaining, numberLocale)}</span>{canEdit && <Button variant="secondary" size="sm" onClick={() => setPayable(row)}><Banknote className="size-4" />{t("common.pay")}</Button>}</div>
                </div>
                <div className="mt-2 flex items-center gap-2"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><div className={state === "overdue" ? "h-full rounded-full bg-red-500" : "h-full rounded-full bg-brand-500"} style={{ width: `${Math.round(progress * 100)}%` }} /></div><span className="flex items-center gap-1 text-[10px] text-slate-400"><CircleAlert className="size-3" />{num(row.paid_amount) > 0 ? `${currency(row.paid_amount, numberLocale)} / ${currency(row.total, numberLocale)}` : `${t("fields.paidAmount")}: -`}</span></div>
              </div>
            );
          })}

          {expenses.map((row) => {
            const remaining = remainingAmount(row.amount, row.paid_amount); const due = daysUntil(row.due_date);
            const state = remaining <= 0 ? "paid" : (due !== null && due < 0 ? "overdue" : (num(row.paid_amount) > 0 ? "partial" : "unpaid"));
            const partner = partners.find((p) => p.id === row.partner_id)?.name as string | undefined;
            return (
              <div key={`e-${String(row.id)}`} className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0"><p className="truncate text-sm font-medium text-slate-900 dark:text-white">{String(row.description || t("sections.expense"))}{partner ? ` · ${partner}` : ""}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500"><CalendarClock className="size-3.5" />{dateLabel(row.due_date, locale)}<span>·</span><span className="capitalize">{String(row.category ?? "")}</span>{due !== null ? <><span>·</span><span>{due < 0 ? `${t("finance.overdueBy")} ${numberLabel(Math.abs(due), numberLocale)} ${t("common.days")}` : due === 0 ? t("finance.dueToday") : `${t("finance.dueIn")} ${numberLabel(due, numberLocale)} ${t("common.days")}`}</span></> : null}</p></div>
                  <div className="flex items-center gap-2"><Badge tone={toneFor(state)}>{t(`options.${state}`)}</Badge><span className="text-sm font-semibold text-slate-900 dark:text-white">{currency(remaining, numberLocale)}</span>{canEdit && <Button variant="secondary" size="sm" onClick={() => { setExpenseTarget(row); setAmount(String(remaining)); }}><Banknote className="size-4" />{t("common.pay")}</Button>}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">{t("finance.accrualNote")}</p>

      <PaymentModal open={payable !== null} purchase={payable} wallets={wallets} onClose={() => setPayable(null)} onSaved={async () => { await load(); await onMutate?.(); }} />
      <Modal open={!!expenseTarget} title={t("common.pay")} onClose={() => setExpenseTarget(null)} footer={<><Button variant="secondary" onClick={() => setExpenseTarget(null)}>{t("common.cancel")}</Button><Button onClick={() => void payExpense()}>{t("common.save")}</Button></>}>
        <Input type="number" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <p className="mt-2 text-xs text-slate-500">{t("finance.remaining")}: {currency(remainingAmount(expenseTarget?.amount, expenseTarget?.paid_amount), numberLocale)}</p>
      </Modal>
    </Card>
  );
}
