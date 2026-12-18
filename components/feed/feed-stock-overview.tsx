"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  PackageX,
  Search,
  Wallet,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useDbStatus } from "@/lib/use-db-status";
import { useI18n } from "@/lib/i18n/provider";
import { useAuth } from "@/lib/auth-client";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/field";
import { ErrorBanner, Loading, SetupNotice } from "@/components/ui/states";
import { daysCover, formatKgSak, kgToSak, stockState } from "@/lib/feed";
import {
  currency,
  dateLabel,
  errorMessage,
  numberLabel,
  num,
} from "@/lib/utils";

interface StockItem {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  min_quantity: number;
  unit_cost: number;
  avg_daily_usage: number;
  sample_days: number;
  last_purchase_date: string | null;
  last_unit_price: number | null;
}

interface StockResponse {
  items: StockItem[];
  totals: {
    total_quantity: number;
    total_value: number;
    low_count: number;
    empty_count: number;
  };
}

const empty: StockResponse = {
  items: [],
  totals: { total_quantity: 0, total_value: 0, low_count: 0, empty_count: 0 },
};

function formatStockTotals(items: StockItem[], numberLocale: string) {
  const byUnit = items.reduce<Record<string, number>>((acc, item) => {
    const unit = item.unit?.trim() || "-";
    acc[unit] = (acc[unit] ?? 0) + num(item.quantity);
    return acc;
  }, {});
  const entries = Object.entries(byUnit).filter(([, qty]) => qty !== 0);
  if (entries.length === 0) return `0`;
  return entries
    .map(([unit, qty]) => `${numberLabel(qty, numberLocale)} ${unit}`)
    .join(" + ");
}

const toneFor = (state: "safe" | "low" | "empty") =>
  state === "safe" ? "green" : state === "low" ? "amber" : "red";

export function FeedStockOverview() {
  const configured = useDbStatus();
  const { t, locale } = useI18n();
  const { canEdit } = useAuth();
  const numberLocale = locale === "id" ? "id-ID" : "en-US";
  const [data, setData] = useState<StockResponse>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortKey, setSortKey] = useState("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  useEffect(() => {
    if (configured !== true) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void (async () => {
      try {
        setData(await apiFetch<StockResponse>("/api/feed-stock"));
      } catch (cause) {
        setError(errorMessage(cause));
      } finally {
        setLoading(false);
      }
    })();
  }, [configured]);

  const items = useMemo(() => {
    const term = query.trim().toLowerCase();
    const rows = data.items.filter((item) => {
      if (term && !item.name.toLowerCase().includes(term)) return false;
      if (statusFilter && stockState(item.quantity, item.min_quantity) !== statusFilter) return false;
      return true;
    });
    const dir = sortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const v = (it: StockItem) => {
        if (sortKey === "name") return it.name;
        if (sortKey === "quantity") return it.quantity;
        if (sortKey === "min_quantity") return it.min_quantity;
        if (sortKey === "status") return ({ empty: 0, low: 1, safe: 2 } as const)[stockState(it.quantity, it.min_quantity)];
        if (sortKey === "avg_daily_usage") return it.avg_daily_usage;
        if (sortKey === "days_cover") return it.sample_days >= 3 ? daysCover(it.quantity, it.avg_daily_usage) ?? -1 : -1;
        if (sortKey === "stock_value") return it.quantity * it.unit_cost;
        if (sortKey === "last_purchase_date") return it.last_purchase_date ?? "";
        return it.name;
      };
      const av = v(a); const bv = v(b);
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: "base" }) * dir;
    });
  }, [data.items, query, statusFilter, sortKey, sortDir]);

  if (configured === null) return <Loading />;
  if (!configured) return <SetupNotice />;

  return (
    <div className="space-y-4">
      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t("fields.totalStock")}
          value={formatStockTotals(data.items, numberLocale)}
          sub={`${numberLabel(data.items.length, numberLocale)} ${t("sections.feedStock")}`}
          icon={Boxes}
          tone="green"
        />
        <StatCard
          label={t("options.low")}
          value={numberLabel(data.totals.low_count, numberLocale)}
          sub={t("dashboard.alertLowStock")}
          icon={AlertTriangle}
          tone="amber"
        />
        <StatCard
          label={t("options.empty")}
          value={numberLabel(data.totals.empty_count, numberLocale)}
          sub={t("sections.feedStock")}
          icon={PackageX}
          tone="violet"
        />
        {canEdit && (
          <StatCard
            label={t("fields.stockValue")}
            value={currency(data.totals.total_value, numberLocale)}
            sub={`${numberLabel(data.items.length, numberLocale)} ${t("sections.feedStock")}`}
            icon={Wallet}
            tone="blue"
          />
        )}
      </div>

      <Card title={t("sections.feedReady")}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-56 max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              className="pl-9"
              placeholder={t("common.search")}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <Select className="w-auto min-w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">{t("common.all")} {t("common.status")}</option>
            <option value="safe">{t("options.safe")}</option>
            <option value="low">{t("options.low")}</option>
            <option value="empty">{t("options.empty")}</option>
          </Select>
        </div>

        {loading ? (
          <Loading />
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">{t("common.noData")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  {([
                    ["name", t("fields.name")],
                    ["quantity", t("fields.quantity")],
                    ["min_quantity", t("fields.minQuantity")],
                    ["status", t("common.status")],
                    ["avg_daily_usage", t("fields.avgDailyUsage")],
                    ["days_cover", t("fields.daysCover")],
                    ...(canEdit ? [["stock_value", t("fields.stockValue")]] : []),
                    ["last_purchase_date", t("fields.lastPurchase")],
                  ] as const).map(([key, label]) => (
                    <th key={key} className="whitespace-nowrap px-3 py-2 font-medium">
                      <button type="button" className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white" onClick={() => { if (sortKey === key) setSortDir((d) => d === "asc" ? "desc" : "asc"); else { setSortKey(key); setSortDir("asc"); } }}>
                        {label}
                        <span className="text-[10px]">{sortKey === key ? (sortDir === "asc" ? "▲" : "▼") : "↕"}</span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => {
                  const state = stockState(item.quantity, item.min_quantity);
                  const cover =
                    item.sample_days >= 3
                      ? daysCover(item.quantity, item.avg_daily_usage)
                      : null;
                  const progress =
                    num(item.min_quantity) > 0
                      ? Math.min((num(item.quantity) / num(item.min_quantity)) * 100, 100)
                      : state === "empty"
                        ? 0
                        : 100;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900 dark:text-white">
                        {item.name}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <div className="font-semibold">
                          {item.unit.toLowerCase() === "kg"
                            ? formatKgSak(item.quantity, numberLocale)
                            : `${numberLabel(item.quantity, numberLocale)} ${item.unit}`}
                        </div>
                        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                          <div
                            className={
                              state === "safe"
                                ? "h-full rounded-full bg-brand-500"
                                : state === "low"
                                  ? "h-full rounded-full bg-amber-500"
                                  : "h-full rounded-full bg-red-500"
                            }
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                        {item.unit.toLowerCase() === "kg"
                          ? formatKgSak(item.min_quantity, numberLocale)
                          : `${numberLabel(item.min_quantity, numberLocale)} ${item.unit}`}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <Badge tone={toneFor(state)}>{t(`options.${state}`)}</Badge>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {item.avg_daily_usage > 0 && item.unit === "kg"
                          ? `${numberLabel(item.avg_daily_usage, numberLocale)} kg`
                          : t("common.insufficientData")}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {cover !== null && item.unit === "kg"
                          ? `${numberLabel(Math.floor(cover), numberLocale)} ${t("common.days")}`
                          : t("common.insufficientData")}
                      </td>
                      {canEdit && (
                        <td className="whitespace-nowrap px-3 py-2.5">
                          {currency(num(item.quantity) * num(item.unit_cost), numberLocale)}
                        </td>
                      )}
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                        {item.last_purchase_date ? (
                          <span>
                            {dateLabel(item.last_purchase_date, locale)}
                            {canEdit && item.last_unit_price != null
                              ? ` · ${currency(item.last_unit_price, numberLocale)}/${item.unit || "kg"}`
                              : ""}
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
          {t("finance.accrualNote")}
        </p>
      </Card>
    </div>
  );
}
