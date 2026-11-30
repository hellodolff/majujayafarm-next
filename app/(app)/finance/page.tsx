"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useI18n } from "@/lib/i18n/provider";
import { apiFetch } from "@/lib/api";
import { useDbStatus } from "@/lib/use-db-status";
import { resourceTabs } from "@/lib/config/resources";
import { hpp } from "@/lib/finance";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { TabBar } from "@/components/ui/tab-bar";
import { ResourceManager } from "@/components/crud/resource-manager";
import { MetricsPanel } from "@/components/metrics/metrics-panel";
import { ErrorBanner, Loading, SetupNotice } from "@/components/ui/states";
import { currency, errorMessage, monthKey, numberLabel, sum } from "@/lib/utils";
import type {
  Batch,
  BatchCost,
  Expense,
  HarvestSale,
  Income,
} from "@/lib/types/database";

interface Data {
  incomes: Income[];
  expenses: Expense[];
  costs: BatchCost[];
  sales: HarvestSale[];
  batches: Batch[];
}

const empty: Data = { incomes: [], expenses: [], costs: [], sales: [], batches: [] };
const palette = ["#16a34a", "#f59e0b", "#0ea5e9", "#8b5cf6", "#f43f5e", "#64748b"];

function months(count: number, locale: string) {
  const intl = new Intl.DateTimeFormat(locale, { month: "short" });
  const now = new Date();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1);
    return { key: monthKey(date), label: intl.format(date) };
  });
}

export default function FinancePage() {
  const { t, locale } = useI18n();
  const configured = useDbStatus();
  const [data, setData] = useState<Data>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState(resourceTabs.finance[0].key);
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
        const [incomes, expenses, costs, sales, batches] = await Promise.all([
          apiFetch<Income[]>("/api/data/incomes"),
          apiFetch<Expense[]>("/api/data/expenses"),
          apiFetch<BatchCost[]>("/api/data/batch_costs"),
          apiFetch<HarvestSale[]>("/api/data/harvest_sales"),
          apiFetch<Batch[]>("/api/data/batches"),
        ]);
        setData({ incomes, expenses, costs, sales, batches });
      } catch (cause) {
        setError(errorMessage(cause));
      } finally {
        setLoading(false);
      }
    })();
  }, [configured]);

  const summary = useMemo(() => {
    const income = sum(data.incomes, (row) => row.amount);
    const expense = sum(data.expenses, (row) => row.amount);
    const harvestedKg = sum(data.sales, (row) => row.quantity);
    const batchCost = sum(data.costs, (row) => row.amount);
    return {
      income,
      expense,
      profit: income - expense,
      margin: income > 0 ? ((income - expense) / income) * 100 : 0,
      harvestedKg,
      hppPerKg: hpp(batchCost, harvestedKg),
    };
  }, [data]);

  const cashflow = months(6, dateLocale).map((month) => ({
    name: month.label,
    income: sum(data.incomes.filter((r) => monthKey(r.date) === month.key), (r) => r.amount),
    expense: sum(data.expenses.filter((r) => monthKey(r.date) === month.key), (r) => r.amount),
  }));

  const breakdown = Object.entries(
    data.expenses.reduce<Record<string, number>>((acc, row) => {
      acc[row.category] = (acc[row.category] ?? 0) + Number(row.amount);
      return acc;
    }, {}),
  ).map(([category, amount]) => ({
    name: t(`options.${category}`) === `options.${category}` ? category : t(`options.${category}`),
    value: amount,
  }));

  const perBatch = Object.entries(
    data.costs.reduce<Record<string, number>>((acc, row) => {
      const key = row.batch_id ?? "unknown";
      acc[key] = (acc[key] ?? 0) + Number(row.amount);
      return acc;
    }, {}),
  ).map(([id, amount]) => ({
    id,
    code: data.batches.find((batch) => batch.id === id)?.code ?? "-",
    amount,
  }));

  if (configured === null) return <Loading />;
  if (!configured) return <SetupNotice />;

  return (
    <>
      <header className="mb-5">
        <h1 className="text-xl font-semibold">{t("finance.title")}</h1>
        <p className="text-sm text-slate-500">{t("finance.subtitle")}</p>
      </header>

      {error && <ErrorBanner message={error} />}
      {loading ? (
        <Loading />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label={t("finance.totalIncome")} value={currency(summary.income, numberLocale)} tone="green" />
            <StatCard label={t("finance.totalExpense")} value={currency(summary.expense, numberLocale)} tone="amber" />
            <StatCard label={t("finance.grossProfit")} value={currency(summary.profit, numberLocale)} tone="blue" />
            <StatCard label={t("finance.margin")} value={`${numberLabel(summary.margin, numberLocale)}%`} tone="violet" />
            <StatCard label={t("finance.hppPerKg")} value={currency(summary.hppPerKg, numberLocale)} tone="green" />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card title={t("finance.monthlyCashflow")}>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cashflow}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis fontSize={11} />
                    <Tooltip formatter={(value) => currency(value, numberLocale)} />
                    <Legend />
                    <Bar dataKey="income" name={t("finance.totalIncome")} fill="#16a34a" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expense" name={t("finance.totalExpense")} fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title={t("finance.costBreakdown")}>
              {breakdown.length === 0 ? (
                <p className="py-16 text-center text-sm text-slate-400">{t("finance.noData")}</p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={breakdown} dataKey="value" nameKey="name" outerRadius={85} label>
                        {breakdown.map((_, index) => (
                          <Cell key={index} fill={palette[index % palette.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => currency(value, numberLocale)} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          <Card title={t("finance.perBatchCost")}>
            {perBatch.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">{t("finance.noData")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2 font-medium">{t("fields.batch")}</th>
                      <th className="py-2 text-right font-medium">{t("common.total")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {perBatch.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2.5 font-medium">{row.code}</td>
                        <td className="py-2.5 text-right">{currency(row.amount, numberLocale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <MetricsPanel />

          <div>
            <TabBar tabs={resourceTabs.finance} active={tab} onChange={setTab} />
            <ResourceManager resourceKey={tab} />
          </div>
        </div>
      )}
    </>
  );
}
