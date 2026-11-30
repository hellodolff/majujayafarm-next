"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Boxes, CircleDollarSign, Layers3, TrendingDown, Users } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { apiFetch } from "@/lib/api";
import { useDbStatus } from "@/lib/use-db-status";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { ErrorBanner, Loading, SetupNotice } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";
import { statusTone } from "@/components/ui/badge";
import { MetricsPanel } from "@/components/metrics/metrics-panel";
import {
  currency,
  dateLabel,
  errorMessage,
  monthKey,
  numberLabel,
  sum,
} from "@/lib/utils";
import type { Batch, Expense, FeedConsumption, Income, InventoryItem } from "@/lib/types/database";

interface Data {
  batches: Batch[];
  incomes: Income[];
  expenses: Expense[];
  inventory: InventoryItem[];
  feed: FeedConsumption[];
}

const empty: Data = { batches: [], incomes: [], expenses: [], inventory: [], feed: [] };

function recentMonths(count: number, locale: string) {
  const intl = new Intl.DateTimeFormat(locale, { month: "short" });
  const now = new Date();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1);
    return {
      key: monthKey(date),
      label: intl.format(date),
    };
  });
}

function recentDays(count: number, locale: string) {
  const intl = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
  const now = new Date();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(now);
    date.setDate(now.getDate() - (count - 1 - index));
    return { key: date.toISOString().slice(0, 10), label: intl.format(date) };
  });
}

export default function DashboardPage() {
  const { t, locale } = useI18n();
  const configured = useDbStatus();
  const [data, setData] = useState<Data>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const numberLocale = locale === "id" ? "id-ID" : "en-US";
  const dateLocale = locale === "id" ? "id-ID" : "en-US";

  useEffect(() => {
    if (configured !== true) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void (async () => {
      try {
        const [batches, incomes, expenses, inventory, feed] = await Promise.all([
          apiFetch<Batch[]>("/api/data/batches"),
          apiFetch<Income[]>("/api/data/incomes"),
          apiFetch<Expense[]>("/api/data/expenses"),
          apiFetch<InventoryItem[]>("/api/data/inventory_items"),
          apiFetch<FeedConsumption[]>("/api/data/feed_consumption"),
        ]);
        setData({ batches, incomes, expenses, inventory, feed });
      } catch (cause) {
        setError(errorMessage(cause));
      } finally {
        setLoading(false);
      }
    })();
  }, [configured]);

  const currentMonth = monthKey(new Date());
  const stats = useMemo(
    () => ({
      population: sum(data.batches, (row) => row.current_population),
      active: data.batches.filter((row) => row.status === "active").length,
      lowStock: data.inventory.filter(
        (row) => row.min_quantity > 0 && row.quantity < row.min_quantity,
      ).length,
      income: sum(
        data.incomes.filter((row) => monthKey(row.date) === currentMonth),
        (row) => row.amount,
      ),
      expense: sum(
        data.expenses.filter((row) => monthKey(row.date) === currentMonth),
        (row) => row.amount,
      ),
    }),
    [data, currentMonth],
  );

  const populationChart = data.batches
    .filter((row) => row.status === "active")
    .slice(0, 8)
    .map((row) => ({ name: row.code, value: row.current_population }));

  const cashflowChart = recentMonths(6, dateLocale).map((month) => ({
    name: month.label,
    income: sum(
      data.incomes.filter((row) => monthKey(row.date) === month.key),
      (row) => row.amount,
    ),
    expense: sum(
      data.expenses.filter((row) => monthKey(row.date) === month.key),
      (row) => row.amount,
    ),
  }));

  const feedChart = recentDays(7, dateLocale).map((day) => ({
    name: day.label,
    kg: sum(
      data.feed.filter((row) => row.date === day.key),
      (row) => row.quantity_kg,
    ),
  }));

  if (configured === null) return <Loading />;
  if (!configured) return <SetupNotice />;

  return (
    <>
      <header className="mb-5">
        <h1 className="text-xl font-semibold">{t("dashboard.title")}</h1>
        <p className="text-sm text-slate-500">{t("dashboard.subtitle")}</p>
      </header>

      {error && <ErrorBanner message={error} />}
      {loading ? (
        <Loading />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label={t("dashboard.totalPopulation")} value={`${numberLabel(stats.population, numberLocale)} ${t("dashboard.heads")}`} icon={Users} tone="green" />
            <StatCard label={t("dashboard.activeBatches")} value={numberLabel(stats.active, numberLocale)} icon={Layers3} tone="blue" />
            <StatCard label={t("dashboard.lowStock")} value={numberLabel(stats.lowStock, numberLocale)} icon={Boxes} tone="amber" />
            <StatCard label={t("dashboard.monthlyIncome")} value={currency(stats.income, numberLocale)} icon={CircleDollarSign} tone="green" />
            <StatCard label={t("dashboard.monthlyExpense")} value={currency(stats.expense, numberLocale)} icon={TrendingDown} tone="violet" />
          </div>

          <MetricsPanel />

          <div className="grid gap-5 lg:grid-cols-2">
            <Card title={t("dashboard.populationByBatch")}>
              {populationChart.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">{t("dashboard.noData")}</p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={populationChart}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" fontSize={11} />
                      <YAxis fontSize={11} />
                      <Tooltip />
                      <Bar dataKey="value" name={t("dashboard.heads")} fill="#16a34a" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card title={t("dashboard.incomeVsExpense")}>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={cashflowChart}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis fontSize={11} />
                    <Tooltip formatter={(value) => currency(value, numberLocale)} />
                    <Legend />
                    <Line type="monotone" dataKey="income" name={t("finance.totalIncome")} stroke="#16a34a" strokeWidth={2} />
                    <Line type="monotone" dataKey="expense" name={t("finance.totalExpense")} stroke="#f59e0b" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title={t("dashboard.feedTrend")}>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={feedChart}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="kg" name={t("dashboard.kg")} fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title={t("dashboard.recentBatches")}>
              <div className="divide-y divide-slate-100">
                {data.batches.slice(0, 5).map((batch) => (
                  <div key={batch.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-medium">{batch.code}</p>
                      <p className="text-xs text-slate-500">{dateLabel(batch.start_date, dateLocale)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-600">
                        {numberLabel(batch.current_population, numberLocale)} {t("dashboard.heads")}
                      </span>
                      <Badge tone={statusTone(batch.status)}>{t(`options.${batch.status}`)}</Badge>
                    </div>
                  </div>
                ))}
                {data.batches.length === 0 && (
                  <p className="py-8 text-center text-sm text-slate-400">{t("dashboard.noData")}</p>
                )}
              </div>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
