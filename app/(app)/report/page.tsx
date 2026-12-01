"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileText } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { apiFetch } from "@/lib/api";
import { useDbStatus } from "@/lib/use-db-status";
import { resources, type Column } from "@/lib/config/resources";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/field";
import { Badge, statusTone } from "@/components/ui/badge";
import { ErrorBanner, Loading, SetupNotice } from "@/components/ui/states";
import {
  currency,
  dateLabel,
  downloadCsv,
  errorMessage,
  numberLabel,
  sum,
  toCsv,
} from "@/lib/utils";

type Row = Record<string, unknown>;

const reportResources: Record<string, string> = {
  daily: "daily_inputs",
  monthly: "incomes",
  batch: "batches",
  population: "batches",
  financial: "incomes",
  inventory: "goods_movements",
  production: "harvest_sales",
};

const dateFields: Record<string, string> = {
  daily: "date",
  monthly: "date",
  batch: "start_date",
  population: "start_date",
  financial: "date",
  inventory: "date",
  production: "date",
};

const labelTables = [
  "commodities",
  "cages",
  "batches",
  "partners",
  "inventory_items",
];

const today = () => new Date().toISOString().slice(0, 10);
const firstOfMonth = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
};

export default function ReportPage() {
  const { t, locale } = useI18n();
  const configured = useDbStatus();
  const numberLocale = locale === "id" ? "id-ID" : "en-US";
  const [type, setType] = useState("daily");
  const [from, setFrom] = useState(firstOfMonth);
  const [to, setTo] = useState(today);
  const [rows, setRows] = useState<Row[]>([]);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resource = resources[reportResources[type]];
  const dateField = dateFields[type];

  useEffect(() => {
    if (configured !== true) return;
    void Promise.all(
      labelTables.map((table) => apiFetch<Array<Record<string, unknown>>>(`/api/data/${table}`)),
    )
      .then((results) => {
        const map: Record<string, string> = {};
        results.forEach((rows) =>
          rows.forEach((row) => {
            map[String(row.id ?? "")] = String(row.name ?? row.code ?? "");
          }),
        );
        setLabels(map);
      })
      .catch(() => setLabels({}));
  }, [configured]);

  useEffect(() => {
    if (configured !== true) return;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ from, to, dateField });
    void apiFetch<Row[]>(`/api/data/${resource.table}?${params}`)
      .then(setRows)
      .catch((cause) => setError(errorMessage(cause)))
      .finally(() => setLoading(false));
  }, [configured, resource, dateField, from, to]);

  const hasAmount = resource.columns.some((column) => column.key === "amount");
  const hasQuantity = resource.columns.some(
    (column) => column.key === "quantity" || column.key === "quantity_kg",
  );
  const hasPopulation = resource.columns.some(
    (column) => column.key === "current_population",
  );

  const totals = useMemo(
    () => ({
      amount: sum(rows, (row) => row.amount),
      quantity: sum(rows, (row) => row.quantity ?? row.quantity_kg),
      population: sum(rows, (row) => row.current_population),
    }),
    [rows],
  );

  function renderCell(row: Row, column: Column) {
    const value = row[column.key];
    if (value == null || value === "") return <span className="text-slate-400">-</span>;
    if (column.format === "date") return dateLabel(value, locale);
    if (column.format === "currency") return currency(value, numberLocale);
    if (column.format === "number") return numberLabel(value, numberLocale);
    if (column.format === "status") {
      const field = resource.fields.find((item) => item.key === column.key);
      const option = field?.options?.find((item) => item.value === String(value));
      if (option) return <Badge tone={statusTone(value)}>{t(option.labelKey)}</Badge>;
      if (labels[String(value)]) return labels[String(value)];
      const translated = t(`options.${String(value)}`);
      return (
        <Badge tone={statusTone(value)}>
          {translated === `options.${String(value)}` ? String(value) : translated}
        </Badge>
      );
    }
    return String(value);
  }

  function plainCell(row: Row, column: Column) {
    const value = row[column.key];
    if (value == null || value === "") return "-";
    if (column.format === "date") return dateLabel(value, locale);
    if (column.format === "currency") return currency(value, numberLocale);
    if (column.format === "number") return numberLabel(value, numberLocale);
    if (column.format === "status") {
      const field = resource.fields.find((item) => item.key === column.key);
      const option = field?.options?.find((item) => item.value === String(value));
      if (option) return t(option.labelKey);
      if (labels[String(value)]) return labels[String(value)];
      const translated = t(`options.${String(value)}`);
      return translated === `options.${String(value)}` ? String(value) : translated;
    }
    return String(value);
  }

  function exportCsv() {
    const content = toCsv(
      rows,
      resource.columns.map((column) => ({ key: column.key, label: t(column.labelKey) })),
    );
    downloadCsv(`${type}-report-${from}-${to}.csv`, content);
  }

  function exportPdf() {
    const title = t(`report.${type}`);
    const period = `${dateLabel(from, locale)} — ${dateLabel(to, locale)}`;
    const headers = resource.columns.map((column) => t(column.labelKey));
    const body = rows
      .map(
        (row) =>
          `<tr>${resource.columns
            .map((column) => `<td>${escapeHtml(plainCell(row, column))}</td>`)
            .join("")}</tr>`,
      )
      .join("");
    const summaryParts: string[] = [];
    if (hasAmount) summaryParts.push(`${t("common.total")}: ${currency(totals.amount, numberLocale)}`);
    if (hasQuantity) summaryParts.push(`${t("common.quantity")}: ${numberLabel(totals.quantity, numberLocale)}`);
    if (hasPopulation) summaryParts.push(`${t("dashboard.totalPopulation")}: ${numberLabel(totals.population, numberLocale)}`);
    const summary = summaryParts.length ? `<p class="summary"><strong>${escapeHtml(t("report.summary"))}:</strong> ${summaryParts.map(escapeHtml).join(" &nbsp;|&nbsp; ")}</p>` : "";
    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title>
<style>
  body{font-family:Arial,Helvetica,sans-serif;margin:24px;color:#0f172a}
  h1{font-size:20px;margin:0 0 4px} p.meta{color:#475569;margin:0 0 16px;font-size:12px}
  .summary{background:#f8fafc;border:1px solid #e2e8f0;padding:8px 12px;border-radius:8px;font-size:12px;margin:0 0 12px}
  table{width:100%;border-collapse:collapse;font-size:11px}
  th,td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left;vertical-align:top}
  th{background:#f1f5f9;font-size:10px;text-transform:uppercase;letter-spacing:.03em}
  @media print{body{margin:12mm}}
</style></head><body>
<h1>${escapeHtml(t("common.appName"))} — ${escapeHtml(title)}</h1>
<p class="meta">${escapeHtml(t("report.records"))}: ${rows.length} &nbsp;|&nbsp; ${escapeHtml(period)}</p>
${summary}
<table><thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table>
<script>window.onload=()=>{window.print();};</script>
</body></html>`;
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(html);
    win.document.close();
  }

  function escapeHtml(value: string) {
    return value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  if (configured === null) return <Loading />;
  if (!configured) return <SetupNotice />;

  return (
    <>
      <header className="mb-4">
        <h1 className="text-lg font-semibold sm:text-xl">{t("report.title")}</h1>
        <p className="text-sm text-slate-500">{t("report.subtitle")}</p>
      </header>

      <Card className="mb-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Label>{t("report.reportType")}</Label>
            <Select value={type} onChange={(event) => setType(event.target.value)}>
              {Object.keys(reportResources).map((key) => (
                <option key={key} value={key}>
                  {t(`report.${key}`)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>{t("common.from")}</Label>
            <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </div>
          <div>
            <Label>{t("common.to")}</Label>
            <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </div>
          <div className="flex items-end gap-2">
            <Button variant="secondary" onClick={exportCsv} disabled={rows.length === 0}>
              <Download className="size-4" />
              {t("common.exportCsv")}
            </Button>
            <Button variant="secondary" onClick={exportPdf} disabled={rows.length === 0}>
              <FileText className="size-4" />
              {t("common.exportPdf")}
            </Button>
          </div>
        </div>
      </Card>

      {error && <ErrorBanner message={error} />}
      {loading ? (
        <Loading />
      ) : (
        <Card
          title={`${t("report.records")}: ${rows.length}`}
          action={
            <span className="text-xs text-slate-500">
              {dateLabel(from, locale)} — {dateLabel(to, locale)}
            </span>
          }
        >
          {rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{t("report.noData")}</p>
          ) : (
            <>
              {(hasAmount || hasQuantity || hasPopulation) && (
                <div className="mb-3 flex flex-wrap gap-3 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/40">
                  <span className="text-slate-500">
                    {t("report.summary")}:
                  </span>
                  {hasAmount && <span>{t("common.total")}: {currency(totals.amount, numberLocale)}</span>}
                  {hasQuantity && <span>{t("common.quantity")}: {numberLabel(totals.quantity, numberLocale)}</span>}
                  {hasPopulation && <span>{t("dashboard.totalPopulation")}: {numberLabel(totals.population, numberLocale)}</span>}
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                    <tr>
                      {resource.columns.map((column) => (
                        <th key={column.key} className="whitespace-nowrap px-3 py-2 font-medium">
                          {t(column.labelKey)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rows.map((row, index) => (
                      <tr key={String(row.id ?? index)} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        {resource.columns.map((column) => (
                          <td key={column.key} className="whitespace-nowrap px-3 py-2.5">
                            {renderCell(row, column)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      )}
    </>
  );
}
