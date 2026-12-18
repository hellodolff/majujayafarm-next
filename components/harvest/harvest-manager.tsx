"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Sprout } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useDbStatus } from "@/lib/use-db-status";
import { useI18n } from "@/lib/i18n/provider";
import { useAuth } from "@/lib/auth-client";
import { useToast } from "@/lib/i18n/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { ErrorBanner, Loading, SetupNotice, EmptyState } from "@/components/ui/states";
import { currency, dateLabel, errorMessage, num, numberLabel } from "@/lib/utils";

type Row = Record<string, unknown>;

interface Form {
  batch_id: string;
  date: string;
  birds: string;
  live_weight_kg: string;
  dasar_bobot: string;
  buyer_id: string;
  potongan_bobot_kg: string;
  harga_per_kg: string;
  biaya_angkut: string;
  payment_term: string;
  due_date: string;
  paid_amount: string;
  note: string;
}

const blank = (): Form => ({
  batch_id: "",
  date: new Date().toISOString().slice(0, 10),
  birds: "",
  live_weight_kg: "",
  dasar_bobot: "live",
  buyer_id: "",
  potongan_bobot_kg: "0",
  harga_per_kg: "",
  biaya_angkut: "0",
  payment_term: "cash",
  due_date: "",
  paid_amount: "",
  note: "",
});

export function HarvestManager() {
  const { t, locale } = useI18n();
  const { canEdit } = useAuth();
  const { notify } = useToast();
  const configured = useDbStatus();
  const numberLocale = locale === "id" ? "id-ID" : "en-US";
  const [rows, setRows] = useState<Row[]>([]);
  const [batches, setBatches] = useState<Array<{ id: string; code: string }>>([]);
  const [buyers, setBuyers] = useState<Array<{ id: string; name: string }>>([]);
  const [form, setForm] = useState<Form>(blank);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<string>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const load = useCallback(async () => {
    if (configured !== true) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [harvests, batchList, partners] = await Promise.all([
        apiFetch<Row[]>("/api/data/harvests"),
        apiFetch<Array<{ id: string; code: string }>>("/api/data/batches"),
        apiFetch<Array<{ id: string; name: string; type: string }>>("/api/data/partners"),
      ]);
      setRows(harvests);
      setBatches(batchList);
      setBuyers(partners.filter((partner) => ["buyer", "both"].includes(partner.type)));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [configured]);

  useEffect(() => {
    void load();
  }, [load]);

  const set = (key: keyof Form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const netWeight = Math.max(num(form.live_weight_kg) - num(form.potongan_bobot_kg), 0);
  const amount = netWeight * num(form.harga_per_kg);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await apiFetch("/api/harvest", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          birds: num(form.birds),
          live_weight_kg: num(form.live_weight_kg),
          potongan_bobot_kg: num(form.potongan_bobot_kg),
          harga_per_kg: num(form.harga_per_kg),
          biaya_angkut: num(form.biaya_angkut),
        }),
      });
      notify(t("common.created"));
      setOpen(false);
      setForm(blank());
      await load();
    } catch (cause) {
      setError(errorMessage(cause));
      notify(errorMessage(cause), "error");
    } finally {
      setSaving(false);
    }
  }

  const filtered = [...rows]
    .filter((row) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      const batch = batches.find((b) => b.id === row.batch_id)?.code ?? "";
      return [row.date, batch, row.birds, row.live_weight_kg, row.net_weight_kg, row.net_amount].some((v) => String(v ?? "").toLowerCase().includes(q));
    })
    .sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      const av = (a as any)[sortKey]; const bv = (b as any)[sortKey];
      const an = Number(av); const bn = Number(bv);
      if (Number.isFinite(an) && Number.isFinite(bn) && String(av ?? "").trim() !== "" && String(bv ?? "").trim() !== "") return (an - bn) * dir;
      return String(av ?? "").localeCompare(String(bv ?? ""), undefined, { numeric: true, sensitivity: "base" }) * dir;
    });

  if (configured === null) return <Loading />;
  if (!configured) return <SetupNotice />;

  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          <Sprout className="size-4 text-brand-600" />
          {t("sections.harvests")}
        </span>
      }
      action={
        canEdit ? (
          <Button size="sm" onClick={() => { setForm(blank()); setOpen(true); }}>
            <Plus className="size-4" />
            {t("common.add")}
          </Button>
        ) : undefined
      }
    >
      {error && <ErrorBanner message={error} />}
      <div className="mb-3 flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder={t("common.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select className="w-auto" value={sortKey} onChange={(e) => setSortKey(e.target.value)}>
          <option value="date">{t("fields.date")}</option>
          <option value="birds">{t("fields.birds")}</option>
          <option value="live_weight_kg">{t("fields.liveWeight")}</option>
          <option value="net_weight_kg">{t("fields.netWeight")}</option>
          <option value="net_amount">{t("fields.netAmount")}</option>
        </Select>
        <Button variant="secondary" size="sm" onClick={() => setSortDir((d) => d === "asc" ? "desc" : "asc")}>{sortDir === "asc" ? "Asc" : "Desc"}</Button>
      </div>
      {loading ? (
        <Loading />
      ) : filtered.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
              <tr>
                {[
                  t("fields.date"), t("fields.batch"), t("fields.birds"), t("fields.liveWeight"),
                  t("fields.weightBasis"), t("fields.weightDeduction"), t("fields.netWeight"),
                  ...(canEdit ? [t("fields.netAmount")] : []),
                ].map((label) => <th key={label} className="whitespace-nowrap px-3 py-2 font-medium">{label}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((row, index) => (
                <tr key={String(row.id ?? index)} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="whitespace-nowrap px-3 py-2.5">{dateLabel(row.date, locale)}</td>
                  <td className="px-3 py-2.5">{batches.find((b) => b.id === row.batch_id)?.code ?? "-"}</td>
                  <td className="px-3 py-2.5">{numberLabel(row.birds, numberLocale)}</td>
                  <td className="px-3 py-2.5">{numberLabel(row.live_weight_kg, numberLocale)}</td>
                  <td className="px-3 py-2.5">{t(`options.${String(row.dasar_bobot ?? "live")}`)}</td>
                  <td className="px-3 py-2.5">{numberLabel(row.potongan_bobot_kg, numberLocale)}</td>
                  <td className="px-3 py-2.5 font-medium">{numberLabel(row.net_weight_kg, numberLocale)}</td>
                  {canEdit && (
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-brand-700 dark:text-brand-400">{currency(row.net_amount, numberLocale)}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={open}
        title={t("sections.harvests")}
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button onClick={() => void save()} disabled={saving}>{t("common.save")}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <Label required>{t("fields.batch")}</Label>
            <Select value={form.batch_id} onChange={(event) => set("batch_id", event.target.value)}>
              <option value="">— {t("common.all")} —</option>
              {batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.code}</option>)}
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label required>{t("fields.date")}</Label>
              <Input type="date" value={form.date} onChange={(event) => set("date", event.target.value)} />
            </div>
            <div>
              <Label required>{t("fields.birds")}</Label>
              <Input type="number" min={0} value={form.birds} onChange={(event) => set("birds", event.target.value)} />
            </div>
          </div>
          <div>
            <Label required>{t("fields.liveWeight")}</Label>
            <Input type="number" min={0} step="any" value={form.live_weight_kg} onChange={(event) => set("live_weight_kg", event.target.value)} />
          </div>
          <div>
            <Label required>{t("fields.weightBasis")}</Label>
            <Select value={form.dasar_bobot} onChange={(event) => set("dasar_bobot", event.target.value)}>
              <option value="">— {t("common.all")} —</option>
              <option value="live">{t("options.live")}</option>
              <option value="carcass">{t("options.carcass")}</option>
            </Select>
          </div>
          <div>
            <Label>{t("fields.buyer")}</Label>
            <Select value={form.buyer_id} onChange={(event) => set("buyer_id", event.target.value)}>
              <option value="">— {t("common.all")} —</option>
              {buyers.map((buyer) => <option key={buyer.id} value={buyer.id}>{buyer.name}</option>)}
            </Select>
          </div>
          <div>
            <Label>{t("fields.weightDeduction")}</Label>
            <Input type="number" min={0} step="any" value={form.potongan_bobot_kg} onChange={(event) => set("potongan_bobot_kg", event.target.value)} />
          </div>
          <div>
            <Label required>{t("fields.pricePerKg")}</Label>
            <Input type="number" min={0} step="any" value={form.harga_per_kg} onChange={(event) => set("harga_per_kg", event.target.value)} />
          </div>

          <div className="rounded-lg border border-brand-200 bg-brand-50 p-3 dark:border-brand-500/30 dark:bg-brand-500/10">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-600 dark:text-slate-300">{t("fields.netWeight")}</span>
              <span className="text-sm font-semibold text-slate-900 dark:text-white">{numberLabel(netWeight, numberLocale)} kg</span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="text-sm text-slate-600 dark:text-slate-300">{t("fields.netAmount")}</span>
              <span className="text-lg font-bold text-brand-700 dark:text-brand-400">{currency(amount, numberLocale)}</span>
            </div>
            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
              {t("common.formula")}: (bobot total kotor − potongan bobot) × harga per kg.
            </p>
          </div>

          <div>
            <Label>{t("fields.transportCost")}</Label>
            <Input type="number" min={0} step="any" value={form.biaya_angkut} onChange={(event) => set("biaya_angkut", event.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>{t("fields.paymentTerm")}</Label>
              <Select value={form.payment_term} onChange={(event) => set("payment_term", event.target.value)}>
                <option value="cash">{t("options.cash")}</option>
                <option value="tempo">{t("options.tempo")}</option>
              </Select>
            </div>
            <div>
              <Label>{t("fields.dueDate")}</Label>
              <Input type="date" value={form.due_date} onChange={(event) => set("due_date", event.target.value)} />
            </div>
          </div>
          {form.payment_term === "tempo" && (
            <div>
              <Label>{t("fields.paidAmount")}</Label>
              <Input type="number" min={0} step="any" value={form.paid_amount} onChange={(event) => set("paid_amount", event.target.value)} />
            </div>
          )}
          <div>
            <Label>{t("fields.notes")}</Label>
            <Textarea value={form.note} onChange={(event) => set("note", event.target.value)} />
          </div>
        </div>
      </Modal>
    </Card>
  );
}
