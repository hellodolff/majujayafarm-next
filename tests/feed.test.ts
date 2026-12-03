import assert from "node:assert/strict";
import test from "node:test";
import {
  daysCover,
  daysUntil,
  paymentState,
  remainingAmount,
  stockState,
  tempoProgress,
} from "../lib/feed";

test("remaining amount never goes negative", () => {
  assert.equal(remainingAmount(1_000_000, 400_000), 600_000);
  assert.equal(remainingAmount(1_000_000, 1_200_000), 0);
});

test("payment state follows paid amount and due date", () => {
  const today = "2026-06-10";
  assert.equal(
    paymentState({ total: 1000, paid_amount: 1000, payment_term: "tempo", due_date: "2026-06-01" }, today),
    "paid",
  );
  assert.equal(
    paymentState({ total: 1000, paid_amount: 300, payment_term: "tempo", due_date: "2026-06-20" }, today),
    "partial",
  );
  assert.equal(
    paymentState({ total: 1000, paid_amount: 0, payment_term: "tempo", due_date: "2026-06-20" }, today),
    "unpaid",
  );
  assert.equal(
    paymentState({ total: 1000, paid_amount: 0, payment_term: "tempo", due_date: "2026-06-01" }, today),
    "overdue",
  );
  assert.equal(
    paymentState({ total: 1000, paid_amount: 0, payment_term: "cash", due_date: "2026-06-01" }, today),
    "unpaid",
  );
});

test("days until counts calendar days and handles past dates", () => {
  assert.equal(daysUntil("2026-06-15", "2026-06-10"), 5);
  assert.equal(daysUntil("2026-06-01", "2026-06-10"), -9);
  assert.equal(daysUntil(null, "2026-06-10"), null);
});

test("stock state uses the minimum threshold", () => {
  assert.equal(stockState(0, 100), "empty");
  assert.equal(stockState(50, 100), "low");
  assert.equal(stockState(100, 100), "safe");
  assert.equal(stockState(50, 0), "safe");
});

test("days cover is unknown without usage history", () => {
  assert.equal(daysCover(100, 0), null);
  assert.equal(daysCover(100, 10), 10);
  assert.equal(daysCover(0, 10), 0);
});

test("tempo progress runs from receipt to due date", () => {
  assert.equal(tempoProgress("2026-06-01", "2026-06-11", "2026-06-06"), 0.5);
  assert.equal(tempoProgress("2026-06-01", "2026-06-11", "2026-05-30"), 0);
  assert.equal(tempoProgress("2026-06-01", "2026-06-11", "2026-06-20"), 1);
});
