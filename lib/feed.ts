// Shared, UI-free feed purchasing logic.
// The database keeps the source of truth; these helpers only format and
// classify what the database already calculated.

export const SAK_KG = 50;

export function kgToSak(kg: unknown): number {
  return toNumber(kg) / SAK_KG;
}

export function sakToKg(sak: unknown): number {
  return toNumber(sak) * SAK_KG;
}

export function formatKgSak(value: unknown, locale = "id-ID"): string {
  const kg = toNumber(value);
  const sak = kg / SAK_KG;
  const fmt = (n: number, max = 2) => new Intl.NumberFormat(locale, { maximumFractionDigits: max }).format(n);
  return `${fmt(kg)} kg (${fmt(sak, 2)} sak)`;
}

export type PaymentState = "unpaid" | "partial" | "paid" | "overdue";
export type StockState = "empty" | "low" | "safe";

export interface PurchaseLike {
  date?: unknown;
  due_date?: unknown;
  payment_term?: unknown;
  payment_status?: unknown;
  total?: unknown;
  paid_amount?: unknown;
}

function toNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function todayISO(now: Date = new Date()): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function remainingAmount(total: unknown, paid: unknown): number {
  return Math.max(toNumber(total) - toNumber(paid), 0);
}

/** Days from today to a date. Negative means the date already passed. */
export function daysUntil(value: unknown, today = todayISO()): number | null {
  if (value == null || value === "") return null;
  const target = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  const base = new Date(`${today.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime()) || Number.isNaN(base.getTime())) return null;
  return Math.round((target.getTime() - base.getTime()) / 86400000);
}

export function paymentState(row: PurchaseLike, today = todayISO()): PaymentState {
  const total = toNumber(row.total);
  const paid = toNumber(row.paid_amount);
  const status = String(row.payment_status ?? "");

  if (total > 0 && paid >= total - 0.01) return "paid";
  if (status === "paid") return "paid";

  const due = daysUntil(row.due_date, today);
  if (String(row.payment_term) === "tempo" && due !== null && due < 0) {
    return "overdue";
  }
  if (paid > 0 || status === "partial") return "partial";
  return "unpaid";
}

export function stockState(quantity: unknown, minQuantity: unknown): StockState {
  const qty = toNumber(quantity);
  const min = toNumber(minQuantity);
  if (qty <= 0) return "empty";
  if (min > 0 && qty < min) return "low";
  return "safe";
}

/** Estimated days the current stock lasts at the average daily usage. */
export function daysCover(quantity: unknown, avgDailyUsage: unknown): number | null {
  const qty = toNumber(quantity);
  const avg = toNumber(avgDailyUsage);
  if (avg <= 0) return null;
  return Math.max(qty, 0) / avg;
}

/** 0..1 progress of a tempo period; clamps overdue periods at 1. */
export function tempoProgress(
  startDate: unknown,
  dueDate: unknown,
  today = todayISO(),
): number {
  const start = daysUntil(startDate, today);
  const due = daysUntil(dueDate, today);
  if (start === null || due === null) return 0;
  const total = due - start;
  if (total <= 0) return 1;
  const elapsed = -start;
  return Math.min(Math.max(elapsed / total, 0), 1);
}
