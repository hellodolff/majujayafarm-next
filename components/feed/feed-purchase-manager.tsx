"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useDbStatus } from "@/lib/use-db-status";
import { useI18n } from "@/lib/i18n/provider";
import { ResourceManager } from "@/components/crud/resource-manager";
import { Button } from "@/components/ui/button";
import { PaymentModal } from "@/components/feed/payment-modal";
import { remainingAmount } from "@/lib/feed";

type Row = Record<string, unknown>;
type Wallet = { id: string; name: string };

export function FeedPurchaseManager() {
  const configured = useDbStatus();
  const { t } = useI18n();
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [payable, setPayable] = useState<{ row: Row; reload: () => Promise<void> } | null>(null);

  useEffect(() => {
    if (configured !== true) return;
    void apiFetch<Wallet[]>("/api/data/wallets")
      .then((rows) => setWallets(rows.map((row) => ({ id: row.id, name: row.name }))))
      .catch(() => setWallets([]));
  }, [configured]);

  const loadWallets = useCallback(async () => {
    try {
      const rows = await apiFetch<Wallet[]>("/api/data/wallets");
      setWallets(rows.map((row) => ({ id: row.id, name: row.name })));
    } catch {
      // The payment still works: the database falls back to the default wallet.
    }
  }, []);

  return (
    <>
      <ResourceManager
        resourceKey="feed_purchases"
        extraRowActions={(row, reload) =>
          String(row.payment_term) === "tempo" &&
          remainingAmount(row.total, row.paid_amount) > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPayable({ row, reload })}
              title={t("common.pay")}
            >
              <Banknote className="size-4" />
              {t("common.pay")}
            </Button>
          ) : null
        }
      />

      <PaymentModal
        open={payable !== null}
        purchase={payable?.row ?? null}
        wallets={wallets}
        onClose={() => setPayable(null)}
        onSaved={async () => {
          await payable?.reload();
          await loadWallets();
        }}
      />
    </>
  );
}
