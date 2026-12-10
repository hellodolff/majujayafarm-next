"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Download, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useDbStatus } from "@/lib/use-db-status";
import { useI18n } from "@/lib/i18n/provider";
import { useAuth } from "@/lib/auth-client";
import { useToast } from "@/lib/i18n/toast-provider";
import { resources, type Column, type Field } from "@/lib/config/resources";
import { paymentState, remainingAmount, type PaymentState } from "@/lib/feed";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Badge, statusTone } from "@/components/ui/badge";
import { EmptyState, ErrorBanner, Loading, SetupNotice } from "@/components/ui/states";
import {
  currency,
  dateLabel,
  downloadCsv,
  errorMessage,
  num,
  numberLabel,
  toCsv,
} from "@/lib/utils";

type Row = Record<string, unknown>;
type Option = { value: string; label: string; role?: string };

const PAGE_SIZE = 10;

function toInputDate(value: unknown) {
  if (value == null || value === "") return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function todayInputDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function rowAgeDays(row: Row) {
  const start = toInputDate(row.start_date);
  if (!start) return null;
  const harvested = String(row.status ?? "") === "harvested";
  const end = harvested && row.end_date ? toInputDate(row.end_date) : todayInputDate();
  const days = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000);
  return Number.isFinite(days) ? Math.max(0, days) : null;
}

const paymentTone = (state: PaymentState) =>
  state === "paid" ? "green" : state === "partial" ? "amber" : state === "overdue" ? "red" : "slate";

const referenceTable: Record<string, string> = {
  commodity_id: "commodities",
  cage_id: "cages",
  batch_id: "batches",
  partner_id: "partners",
  supplier_id: "partners",
  buyer_id: "partners",
  item_id: "inventory_items",
};

const refKey = (table: string, labelColumn: string) => `${table}:${labelColumn}`;

function isSystemRow(table: string, row: Row) {
  return (
    (table === "expenses" || table === "financial_transactions") &&
    !!row.source_table
  );
}

export function ResourceManager({
  resourceKey,
  extraRowActions,
  onMutate,
}: {
  resourceKey: string;
  extraRowActions?: (row: Row, reload: () => Promise<void>) => ReactNode;
  onMutate?: () => void | Promise<void>;
}) {
  const config = resources[resourceKey];
  if (!config) throw new Error(`Unknown resource: ${resourceKey}`);

  const configured = useDbStatus();
  const { canEdit } = useAuth();
  const { t, locale } = useI18n();
  const { notify } = useToast();
  const numberLocale = locale === "id" ? "id-ID" : "en-US";
  const readOnly = config.readOnly || !canEdit;
  // Money columns are business data: viewers see quantities only.
  const columns = canEdit
    ? config.columns
    : config.columns.filter(
        (column) => column.format !== "currency" && column.format !== "remaining",
      );

  const [rows, setRows] = useState<Row[]>([]);
  const [optionsByRef, setOptionsByRef] = useState<Record<string, Option[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (configured !== true) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setRows(await apiFetch<Row[]>(`/api/data/${config.table}`));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [configured, config]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (configured !== true) return;
    const specs = new Map<string, { table: string; labelColumn: string }>();
    config.fields.forEach((f) => {
      if (f.reference) specs.set(refKey(f.reference.table, f.reference.labelColumn), f.reference);
    });
    config.columns.forEach((c) => {
      const table = referenceTable[c.key];
      if (table) {
        const labelColumn = table === "batches" ? "code" : "name";
        specs.set(refKey(table, labelColumn), { table, labelColumn });
      }
    });

    void Promise.all(
      [...specs.entries()].map(async ([key, spec]) => {
        try {
          const items = await apiFetch<Array<Record<string, unknown>>>(
            `/api/data/${spec.table}`,
          );
          return [
            key,
            items.map((item) => ({
              value: String(item.id ?? ""),
              label: String(item[spec.labelColumn] ?? item.name ?? item.code ?? ""),
              role:
                typeof item.type === "string"
                  ? item.type
                  : typeof item.category === "string"
                    ? item.category
                    : undefined,
            })),
          ] as const;
        } catch {
          return [key, []] as const;
        }
      }),
    ).then((entries) => setOptionsByRef(Object.fromEntries(entries)));
  }, [configured, config]);

  useEffect(() => setPage(0), [query, resourceKey]);

  useEffect(() => {
    if (!formOpen || editing) return;
    const walletKey = refKey("wallets", "name");
    const walletOptions = optionsByRef[walletKey] ?? [];
    if (walletOptions.length === 0) return;
    setForm((current) => {
      let changed = false;
      const next = { ...current };
      for (const field of config.fields) {
        if (field.reference?.table !== "wallets") continue;
        if (String(next[field.key] ?? "").trim()) continue;
        next[field.key] = walletOptions[0].value;
        changed = true;
      }
      return changed ? next : current;
    });
  }, [formOpen, editing, optionsByRef, config.fields]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) =>
      Object.values(row).some((value) =>
        String(value ?? "").toLowerCase().includes(term),
      ),
    );
  }, [rows, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const formFields = config.fields.filter(
    (f) => !f.visibleWhen || String(form[f.visibleWhen.key] ?? "") === f.visibleWhen.value,
  );

  function openForm(row?: Row) {
    const today = todayInputDate();
    setEditing(row ?? null);
    setForm(
      Object.fromEntries(
        config.fields.map((f) => {
          if (row) {
            const value = row[f.key];
            if (value != null && String(value) !== "") {
              return [f.key, f.kind === "date" ? toInputDate(value) : String(value)];
            }
            if (
              f.kind === "date" &&
              f.visibleWhen &&
              String(row[f.visibleWhen.key] ?? "") === f.visibleWhen.value
            ) {
              return [f.key, today];
            }
            return [f.key, ""];
          }
          if (f.visibleWhen) return [f.key, ""];
          return [
            f.key,
            f.defaultValue ?? (f.kind === "date" ? today : ""),
          ];
        }),
      ),
    );
    setFormOpen(true);
  }

  function updateField(field: Field, value: string) {
    setForm((current) => {
      const next = { ...current, [field.key]: value };
      config.fields.forEach((f) => {
        if (f.visibleWhen?.key !== field.key) return;
        if (value === f.visibleWhen.value) {
          if (!next[f.key]) {
            next[f.key] =
              f.defaultValue ?? (f.kind === "date" ? todayInputDate() : "");
          }
        } else {
          next[f.key] = "";
        }
      });
      return next;
    });
  }

  function fieldValue(field: Field) {
    if (field.options) {
      return (
        <Select
          value={form[field.key] ?? ""}
          onChange={(event) => updateField(field, event.target.value)}
        >
          <option value="">-</option>
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.labelKey)}
            </option>
          ))}
        </Select>
      );
    }
    if (field.reference) {
      const key = refKey(field.reference.table, field.reference.labelColumn);
      return (
        <Select
          value={form[field.key] ?? ""}
          onChange={(event) => updateField(field, event.target.value)}
        >
          <option value="">-</option>
          {(optionsByRef[key] ?? [])
            .filter(
              (option) =>
                !field.filterRoles ||
                (option.role != null && field.filterRoles.includes(option.role)),
            )
            .map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
        </Select>
      );
    }
    if (field.kind === "preview") {
      if (field.key === "purchase_total_preview") {
        const quantity = num(form.quantity ?? "0");
        const unitPrice = num(form.unit_price ?? "0");
        const total = quantity * unitPrice;
        return (
          <div className="rounded-lg border border-brand-200 bg-brand-50 p-3 dark:border-brand-500/30 dark:bg-brand-500/10 sm:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-600 dark:text-slate-300">{t("fields.purchaseTotal")}</span>
              <span className="text-lg font-bold text-brand-700 dark:text-brand-400">
                {currency(total, numberLocale)}
              </span>
            </div>
            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
              {numberLabel(quantity, numberLocale)} × {currency(unitPrice, numberLocale)}.
            </p>
          </div>
        );
      }
      const grossWeight = num(form.live_weight_kg ?? "0");
      const deduction = num(form.potongan_bobot_kg ?? "0");
      const pricePerKg = num(form.harga_per_kg ?? "0");
      const netWeight = Math.max(grossWeight - deduction, 0);
      const netAmount = netWeight * pricePerKg;
      return (
        <div className="rounded-lg border border-brand-200 bg-brand-50 p-3 dark:border-brand-500/30 dark:bg-brand-500/10 sm:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-slate-600 dark:text-slate-300">{t("fields.netWeight")}</span>
            <span className="text-sm font-semibold text-slate-900 dark:text-white">{numberLabel(netWeight, numberLocale)} kg</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-sm text-slate-600 dark:text-slate-300">{t("fields.netAmount")}</span>
            <span className="text-lg font-bold text-brand-700 dark:text-brand-400">{currency(netAmount, numberLocale)}</span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            {t("common.formula")}: (bobot total kotor − potongan bobot) × harga per kg.
          </p>
        </div>
      );
    }
    if (field.kind === "textarea") {
      return (
        <Textarea
          value={form[field.key] ?? ""}
          onChange={(event) => updateField(field, event.target.value)}
        />
      );
    }
    return (
      <Input
        type={field.kind === "number" ? "number" : field.kind === "date" ? "date" : "text"}
        step={field.kind === "number" ? "any" : undefined}
        value={form[field.key] ?? ""}
        onChange={(event) => updateField(field, event.target.value)}
      />
    );
  }

  async function save() {
    if (configured !== true) return;
    const missing = formFields.find(
      (f) => f.required && f.kind !== "preview" && !String(form[f.key] ?? "").trim(),
    );
    if (missing) {
      notify(`${t(missing.labelKey)}: ${t("common.failed")}`, "error");
      return;
    }

    const payload: Record<string, unknown> = {};
    config.fields.forEach((f) => {
      if (f.kind === "preview") return;
      if (f.visibleWhen && String(form[f.visibleWhen.key] ?? "") !== f.visibleWhen.value) {
        // Clear dependent values when their trigger condition is gone.
        payload[f.key] = null;
        return;
      }
      const raw = String(form[f.key] ?? "");
      if (f.kind === "number") payload[f.key] = raw === "" ? 0 : num(raw);
      else if (raw === "" && (f.reference || f.kind === "select" || f.kind === "date"))
        payload[f.key] = null;
      else payload[f.key] = raw;
    });

    setSaving(true);
    let saveError: string | null = null;
    try {
      if (editing) {
        await apiFetch(`/api/data/${config.table}`, {
          method: "PATCH",
          body: JSON.stringify({ id: editing.id, ...payload }),
        });
      } else {
        await apiFetch(`/api/data/${config.table}`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
    } catch (cause) {
      saveError = errorMessage(cause);
    }
    setSaving(false);

    if (saveError) {
      notify(saveError, "error");
      return;
    }
    notify(t(editing ? "common.updated" : "common.created"));
    setFormOpen(false);
    await load();
    await onMutate?.();
  }

  async function remove(row: Row) {
    if (configured !== true || !window.confirm(t("common.confirmDelete"))) return;
    try {
      await apiFetch(`/api/data/${config.table}`, {
        method: "DELETE",
        body: JSON.stringify({ id: row.id }),
      });
      notify(t("common.deleted"));
      await load();
      await onMutate?.();
    } catch (cause) {
      notify(errorMessage(cause), "error");
    }
  }

  function renderCell(row: Row, column: Column) {
    if (column.format === "age") {
      const days = rowAgeDays(row);
      return days == null ? (
        <span className="text-slate-400">-</span>
      ) : (
        numberLabel(days, numberLocale)
      );
    }
    if (column.format === "payment") {
      const state = paymentState(row);
      return <Badge tone={paymentTone(state)}>{t(`options.${state}`)}</Badge>;
    }
    if (column.format === "remaining") {
      const remaining = remainingAmount(row.total, row.paid_amount);
      return remaining > 0 ? (
        <span className="font-medium text-amber-700 dark:text-amber-400">
          {currency(remaining, numberLocale)}
        </span>
      ) : (
        <span className="text-slate-400">-</span>
      );
    }
    const value = row[column.key];
    if (value == null || value === "")
      return <span className="text-slate-400">-</span>;
    if (column.format === "currency") return currency(value, numberLocale);
    if (column.format === "date") return dateLabel(value, locale);
    if (column.format === "number") return numberLabel(value, numberLocale);
    if (column.format === "status") {
      const field = config.fields.find((f) => f.key === column.key);
      if (field?.options) {
        const option = field.options.find((o) => o.value === String(value));
        return (
          <Badge tone={statusTone(value)}>{option ? t(option.labelKey) : String(value)}</Badge>
        );
      }
      const table = field?.reference?.table ?? referenceTable[column.key];
      const labelColumn =
        field?.reference?.labelColumn ?? (table === "batches" ? "code" : "name");
      const label = table
        ? optionsByRef[refKey(table, labelColumn)]?.find(
            (option) => option.value === String(value),
          )?.label
        : null;
      if (label) return label;
      const translated = t(`options.${String(value)}`);
      return (
        <Badge tone={statusTone(value)}>
          {translated === `options.${String(value)}` ? String(value) : translated}
        </Badge>
      );
    }
    return String(value);
  }

  function exportCsv() {
    const content = toCsv(
      filtered.map((row) => ({ ...row, age: rowAgeDays(row) ?? "" })) as Array<
        Record<string, unknown>
      >,
      columns.map((column) => ({ key: column.key, label: t(column.labelKey) })),
    );
    downloadCsv(`${resourceKey}-${new Date().toISOString().slice(0, 10)}.csv`, content);
  }

  if (configured === null) return <Loading />;
  if (!configured) return <SetupNotice />;

  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            className="pl-9"
            placeholder={t("common.search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <Button variant="secondary" size="sm" onClick={exportCsv}>
          <Download className="size-4" />
          {t("common.exportCsv")}
        </Button>
        {!readOnly && (
          <Button size="sm" onClick={() => openForm()}>
            <Plus className="size-4" />
            {t("common.add")}
          </Button>
        )}
      </div>

      {error && <ErrorBanner message={error} />}
      {loading ? (
        <Loading />
      ) : visible.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
              <tr>
                {columns.map((column) => (
                  <th key={column.key} className="whitespace-nowrap px-3 py-2 font-medium">
                    {t(column.labelKey)}
                  </th>
                ))}
                {!readOnly && (
                  <th className="sticky right-0 z-10 whitespace-nowrap border-l border-slate-200 bg-white px-3 py-2 text-right font-medium dark:border-slate-800 dark:bg-slate-900">
                    {t("common.actions")}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visible.map((row, index) => (
                <tr key={String(row.id ?? index)} className="group hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  {columns.map((column) => (
                    <td key={column.key} className="whitespace-nowrap px-3 py-2.5">
                      {renderCell(row, column)}
                    </td>
                  ))}
                  {!readOnly && (
                    <td className="sticky right-0 z-10 whitespace-nowrap border-l border-slate-200 bg-white px-3 py-2.5 text-right group-hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:group-hover:bg-slate-800/40">
                      {isSystemRow(config.table, row) ? (
                        <Badge tone="slate">{t("common.auto")}</Badge>
                      ) : (
                        <div className="inline-flex gap-1">
                          {extraRowActions?.(row, load)}
                          <Button variant="ghost" size="sm" onClick={() => openForm(row)} aria-label={t("common.edit")}>
                            <Pencil className="size-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => void remove(row)} aria-label={t("common.delete")}>
                            <Trash2 className="size-4 text-red-500" />
                          </Button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > PAGE_SIZE && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {filtered.length} {t("common.records")}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              &lsaquo;
            </Button>
            <span>
              {page + 1} / {pageCount}
            </span>
            <Button variant="secondary" size="sm" disabled={page >= pageCount - 1} onClick={() => setPage((p) => p + 1)}>
              &rsaquo;
            </Button>
          </div>
        </div>
      )}

      <Modal
        open={formOpen}
        title={editing ? t("common.edit") : t("common.add")}
        onClose={() => setFormOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              {t("common.save")}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {formFields.map((field) => (
            <div key={field.key} className={field.kind === "textarea" || field.kind === "preview" ? "sm:col-span-2" : ""}>
              <Label required={field.required}>{t(field.labelKey)}</Label>
              {fieldValue(field)}
            </div>
          ))}
        </div>
      </Modal>
    </Card>
  );
}
