"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { useI18n } from "@/lib/i18n/provider";
import { useToast } from "@/lib/i18n/toast-provider";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/field";
import { currency, errorMessage, num } from "@/lib/utils";
import { remainingAmount, todayISO } from "@/lib/feed";

type Row = Record<string, unknown>;
type Wallet = { id: string; name: string };

export function PaymentModal({
  open,
  purchase,
  wallets,
  onClose,
  onSaved,
}: {
  open: boolean;
  purchase: Row | null;
  wallets: Wallet[];
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const { t, locale } = useI18n();
  const { notify } = useToast();
  const numberLocale = locale === "id" ? "id-ID" : "en-US";
  const remaining = purchase ? remainingAmount(purchase.total, purchase.paid_amount) : 0;

  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState("");
  const [walletId, setWalletId] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !purchase) return;
    setDate(todayISO());
    setAmount(String(remainingAmount(purchase.total, purchase.paid_amount)));
    setWalletId(String(purchase.wallet_id ?? wallets[0]?.id ?? ""));
    setNotes("");
  }, [open, purchase, wallets]);

  async function submit() {
    if (!purchase) return;
    if (num(amount) <= 0) {
      notify(t("common.failed"), "error");
      return;
    }
    setSaving(true);
    try {
      await apiFetch("/api/data/feed_payments", {
        method: "POST",
        body: JSON.stringify({
          purchase_id: purchase.id,
          date,
          amount: num(amount),
          wallet_id: walletId || null,
          notes,
        }),
      });
      notify(t("common.saved"));
      await onSaved();
      onClose();
    } catch (cause) {
      notify(errorMessage(cause), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title={`${t("common.pay")} · ${t("sections.feedPurchases")}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      {purchase && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-500/25 dark:bg-amber-500/10">
          <div className="flex justify-between gap-3">
            <span className="text-slate-600 dark:text-amber-200/80">{t("fields.purchaseTotal")}</span>
            <span className="font-semibold">{currency(purchase.total, numberLocale)}</span>
          </div>
          <div className="mt-1 flex justify-between gap-3">
            <span className="text-slate-600 dark:text-amber-200/80">{t("fields.remaining")}</span>
            <span className="font-bold text-amber-700 dark:text-amber-300">
              {currency(remaining, numberLocale)}
            </span>
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label required>{t("fields.date")}</Label>
          <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </div>
        <div>
          <Label required>{t("fields.paymentAmount")}</Label>
          <Input
            type="number"
            step="any"
            min="0"
            max={remaining}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </div>
        {wallets.length > 0 && (
          <div className="sm:col-span-2">
            <Label>{t("fields.wallet")}</Label>
            <Select value={walletId} onChange={(event) => setWalletId(event.target.value)}>
              {wallets.map((wallet) => (
                <option key={wallet.id} value={wallet.id}>
                  {wallet.name}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="sm:col-span-2">
          <Label>{t("fields.notes")}</Label>
          <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
        </div>
      </div>
    </Modal>
  );
}
