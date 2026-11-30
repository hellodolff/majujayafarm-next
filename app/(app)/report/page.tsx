"use client";

import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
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

  function exportCsv() {
    const content = toCsv(
      rows,
      resource.columns.map((column) => ({ key: column.key, label: t(column.labelKey) })),
    );
    downloadCsv(`${type}-report-${from}-${to}.csv`, content);
  }

  if (configured === null) return <Loading />;
  if (!configured) return <SetupNotice />;

  return (
    <>
      <header className="mb-5">
        <h1 className="text-xl font-semibold">{t("report.title")}</h1>
        <p className="text-sm text-slate-500">{t("report.subtitle")}</p>
      </header>

      <Card className="mb-5">
        <div className="grid gap-4 sm:grid-cols-4">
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
          <div className="flex items-end">
            <Button variant="secondary" onClick={exportCsv} disabled={rows.length === 0}>
              <Download className="size-4" />
              {t("common.exportCsv")}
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
            <p className="py-10 text-center text-sm text-slate-400">{t("report.noData")}</p>
          ) : (
            <>
              {(hasAmount || hasQuantity || hasPopulation) && (
                <div className="mb-4 flex flex-wrap gap-4 rounded-lg bg-slate-50 p-3 text-sm">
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
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      {resource.columns.map((column) => (
                        <th key={column.key} className="whitespace-nowrap px-3 py-2 font-medium">
                          {t(column.labelKey)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row, index) => (
                      <tr key={String(row.id ?? index)} className="hover:bg-slate-50">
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
