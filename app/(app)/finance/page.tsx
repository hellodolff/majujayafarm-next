"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CircleDollarSign, Percent, Scale, TrendingUp, Wallet } from "lucide-react";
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
import { useTheme } from "@/lib/theme";
import { apiFetch } from "@/lib/api";
import { useDbStatus } from "@/lib/use-db-status";
import { resourceTabs } from "@/lib/config/resources";
import { hpp } from "@/lib/finance";
import { remainingAmount } from "@/lib/feed";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { TabBar } from "@/components/ui/tab-bar";
import { ResourceManager } from "@/components/crud/resource-manager";
import { MetricsPanel } from "@/components/metrics/metrics-panel";
import { PayablesPanel } from "@/components/finance/payables-panel";
import { ReceivablesPanel } from "@/components/finance/receivables-panel";
import { ErrorBanner, Loading, SetupNotice } from "@/components/ui/states";
import { compactNumber, currency, dateLabel, errorMessage, monthKey, num, numberLabel, sum } from "@/lib/utils";
import type {
  Batch,
  BatchCost,
  Expense,
  HarvestSale,
  Income,
} from "@/lib/types/database";

type Row = Record<string, unknown>;

interface Data {
  incomes: Income[];
  expenses: Expense[];
  costs: BatchCost[];
  harvestSales: HarvestSale[];
  sales: Row[];
  harvests: Row[];
  batches: Batch[];
  wallets: Row[];
  transactions: Row[];
  feedPurchases: Row[];
}

const empty: Data = { incomes: [], expenses: [], costs: [], harvestSales: [], sales: [], harvests: [], batches: [], wallets: [], transactions: [], feedPurchases: [] };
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
  const { theme } = useTheme();
  const configured = useDbStatus();
  const [data, setData] = useState<Data>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState(resourceTabs.finance[0].key);
  const [refreshKey, setRefreshKey] = useState(0);
  const numberLocale = locale === "id" ? "id-ID" : "en-US";
  const dateLocale = locale === "id" ? "id-ID" : "en-US";
  const isDark = theme === "dark";
  const gridStroke = isDark ? "#1e293b" : "#e2e8f0";
  const axisStroke = isDark ? "#64748b" : "#94a3b8";
  const tooltipStyle = {
    backgroundColor: isDark ? "#0f172a" : "#ffffff",
    border: `1px solid ${isDark ? "#1e293b" : "#e2e8f0"}`,
    borderRadius: 8,
    color: isDark ? "#e2e8f0" : "#0f172a",
    fontSize: 12,
  };

  const loadData = useCallback(async (silent = false) => {
    if (configured !== true) return;
    if (!silent) setLoading(true);
    try {
      const [incomes, expenses, costs, harvestSales, sales, harvests, batches, wallets, transactions, feedPurchases] = await Promise.all([
        apiFetch<Income[]>("/api/data/incomes"),
        apiFetch<Expense[]>("/api/data/expenses"),
        apiFetch<BatchCost[]>("/api/data/batch_costs"),
        apiFetch<HarvestSale[]>("/api/data/harvest_sales"),
        apiFetch<Row[]>("/api/data/sales"),
        apiFetch<Row[]>("/api/data/harvests"),
        apiFetch<Batch[]>("/api/data/batches"),
        apiFetch<Row[]>("/api/data/wallets"),
        apiFetch<Row[]>("/api/data/financial_transactions"),
        apiFetch<Row[]>("/api/data/feed_purchases"),
      ]);
      setData({ incomes, expenses, costs, harvestSales, sales, harvests, batches, wallets, transactions, feedPurchases });
      setError(null);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [configured]);

  useEffect(() => {
    if (configured !== true) {
      setLoading(false);
      return;
    }
    void loadData();
  }, [configured, loadData]);

  const handleMutate = useCallback(async () => {
    await loadData(true);
    setRefreshKey((value) => value + 1);
  }, [loadData]);

  const summary = useMemo(() => {
    const harvestSalesRevenue = data.harvestSales.reduce((total, row) => total + num(row.quantity) * num(row.price_per_kg), 0);
    const salesRevenue = data.sales.reduce((total, row) => total + num(row.net_amount), 0);
    const income = sum(data.incomes, (row) => row.amount) + harvestSalesRevenue + salesRevenue;
    const harvestedKg =
      sum(data.harvestSales, (row) => row.quantity) +
      data.sales.reduce((total, row) => total + num(row.quantity), 0);
    const batchCost = sum(data.costs, (row) => row.amount);
    const harvestCost = data.harvests.reduce((total, row) => total + num(row.harvest_cost) + num(row.biaya_angkut), 0);
    const expense = sum(data.expenses, (row) => row.amount) + batchCost + harvestCost;
    return {
      income,
      expense,
      profit: income - expense,
      margin: income > 0 ? ((income - expense) / income) * 100 : 0,
      harvestedKg,
      hppPerKg: hpp(expense, harvestedKg),
      salesRevenue,
      harvestSalesRevenue,
      incomeCount: data.incomes.length + data.sales.length + data.harvestSales.length,
      expenseCount: data.expenses.length + data.costs.length + data.harvests.filter((row) => num(row.biaya_angkut) + num(row.harvest_cost) > 0).length,
    };
  }, [data]);

  const cashflow = months(6, dateLocale).map((month) => {
    const harvestSales = data.harvestSales.filter((r) => monthKey(r.date) === month.key);
    const sales = data.sales.filter((r) => monthKey(String(r.date ?? "")) === month.key);
    const harvests = data.harvests.filter((r) => monthKey(String(r.date ?? "")) === month.key);
    const batchCosts = data.costs.filter((r) => monthKey(r.date) === month.key);
    return {
      name: month.label,
      income:
        sum(data.incomes.filter((r) => monthKey(r.date) === month.key), (r) => r.amount) +
        harvestSales.reduce((total, row) => total + num(row.quantity) * num(row.price_per_kg), 0) +
        sales.reduce((total, row) => total + num(row.net_amount), 0),
      expense:
        sum(data.expenses.filter((r) => monthKey(r.date) === month.key), (r) => r.amount) +
        sum(batchCosts, (row) => row.amount) +
        harvests.reduce((total, row) => total + num(row.harvest_cost) + num(row.biaya_angkut), 0),
    };
  });

  const breakdown = Object.entries(
    data.expenses.reduce<Record<string, number>>((acc, row) => {
      acc[row.category] = (acc[row.category] ?? 0) + Number(row.amount);
      return acc;
    }, {}),
  ).map(([category, amount]) => ({
    name: t(`options.${category}`) === `options.${category}` ? category : t(`options.${category}`),
    value: amount,
  }));

  const walletBalances = data.wallets.map((wallet) => {
    const balance = data.transactions
      .filter((row) => row.wallet_id === wallet.id)
      .reduce(
        (total, row) =>
          total + (row.direction === "in" ? num(row.amount) : -num(row.amount)),
        num(wallet.opening_balance),
      );
    return {
      id: String(wallet.id),
      name: String(wallet.name ?? ""),
      type: String(wallet.type ?? ""),
      balance,
    };
  });
  const totalWalletBalance = walletBalances.reduce(
    (total, wallet) => total + wallet.balance,
    0,
  );
  const totalPayable = data.feedPurchases
    .filter((row) => String(row.payment_term) === "tempo")
    .reduce((total, row) => total + remainingAmount(row.total, row.paid_amount), 0);

  const recentLedger = useMemo(
    () =>
      [...data.transactions]
        .sort((a, b) => {
          const byDate = String(b.date ?? "").localeCompare(String(a.date ?? ""));
          if (byDate !== 0) return byDate;
          return String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""));
        })
        .slice(0, 8),
    [data.transactions],
  );

  const perBatch = Object.entries([
    ...data.costs.map((row) => ({ batch_id: row.batch_id, amount: num(row.amount) })),
    ...data.harvests.map((row) => ({
      batch_id: row.batch_id as string | null,
      amount: num(row.harvest_cost) + num(row.biaya_angkut),
    })),
  ].reduce<Record<string, number>>((acc, row) => {
    const key = row.batch_id ?? "unknown";
    acc[key] = (acc[key] ?? 0) + num(row.amount);
    return acc;
  }, {})).map(([id, amount]) => ({
    id,
    code: data.batches.find((batch) => batch.id === id)?.code ?? "-",
    amount,
  }));

  if (configured === null) return <Loading />;
  if (!configured) return <SetupNotice />;

  return (
    <>
      <header className="mb-4">
        <h1 className="text-lg font-semibold sm:text-xl">{t("finance.title")}</h1>
        <p className="text-sm text-slate-500">{t("finance.subtitle")}</p>
      </header>

      {error && <ErrorBanner message={error} />}
      {loading ? (
        <Loading />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-5">
            <StatCard
              label={t("finance.totalIncome")}
              value={currency(summary.income, numberLocale)}
              sub={`${numberLabel(summary.incomeCount, numberLocale)} ${t("finance.entries")}`}
              icon={Wallet}
              tone="green"
            />
            <StatCard
              label={t("finance.totalExpense")}
              value={currency(summary.expense, numberLocale)}
              sub={`${numberLabel(summary.expenseCount, numberLocale)} ${t("finance.entries")}`}
              icon={CircleDollarSign}
              tone="amber"
            />
            <StatCard
              label={t("finance.grossProfit")}
              value={currency(summary.profit, numberLocale)}
              sub={t("finance.netNote")}
              icon={TrendingUp}
              tone="blue"
            />
            <StatCard
              label={t("finance.margin")}
              value={`${numberLabel(summary.margin, numberLocale)}%`}
              sub={t("finance.fromIncome")}
              icon={Percent}
              tone="violet"
            />
            <StatCard
              label={t("finance.hppPerKg")}
              value={currency(summary.hppPerKg, numberLocale)}
              sub={`${t("finance.fromHarvest")} ${numberLabel(summary.harvestedKg, numberLocale)} kg`}
              icon={Scale}
              tone="green"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card
              title={t("finance.wallets")}
              action={
                <span className="text-sm font-semibold text-brand-700 dark:text-brand-400">
                  {currency(totalWalletBalance, numberLocale)}
                </span>
              }
            >
              {walletBalances.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">
                  {t("finance.noWallets")}
                </p>
              ) : (
                <div className="space-y-2">
                  {walletBalances.map((wallet) => (
                    <div
                      key={String(wallet.id)}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                    >
                      <span className="flex min-w-0 items-center gap-2 text-sm">
                        <Wallet className="size-4 shrink-0 text-brand-600 dark:text-brand-400" />
                        <span className="truncate text-slate-700 dark:text-slate-200">
                          {String(wallet.name ?? "")}
                        </span>
                        <Badge tone="slate">{t(`options.${String(wallet.type ?? "")}`)}</Badge>
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-slate-900 dark:text-white">
                        {currency(wallet.balance, numberLocale)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200 pt-3 text-sm dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">
                  {t("finance.totalPayable")}
                </span>
                <span className="font-semibold text-amber-700 dark:text-amber-400">
                  {currency(totalPayable, numberLocale)}
                </span>
              </div>
            </Card>

            <PayablesPanel refreshKey={refreshKey} onMutate={handleMutate} />
            <ReceivablesPanel refreshKey={refreshKey} onMutate={handleMutate} />
          </div>

          <Card title={t("finance.cashflow")}>
            {recentLedger.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">{t("finance.noData")}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentLedger.map((row) => {
                  const isIn = row.direction === "in";
                  const wallet = data.wallets.find((item) => item.id === row.wallet_id);
                  return (
                    <div
                      key={String(row.id)}
                      className="flex items-center justify-between gap-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm text-slate-800 dark:text-slate-100">
                          {String(row.description ?? "-")}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {dateLabel(row.date, locale)}
                          {wallet?.name ? ` · ${String(wallet.name)}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge tone={isIn ? "green" : "amber"}>
                          {t(`options.${isIn ? "in" : "out"}`)}
                        </Badge>
                        <span
                          className={
                            isIn
                              ? "text-sm font-semibold text-brand-700 dark:text-brand-400"
                              : "text-sm font-semibold text-amber-700 dark:text-amber-400"
                          }
                        >
                          {isIn ? "+" : "−"}
                          {currency(row.amount, numberLocale)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
              {t("finance.accrualNote")}
            </p>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={t("finance.monthlyCashflow")}>
              <div className="h-60 sm:h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cashflow}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                    <XAxis dataKey="name" fontSize={11} stroke={axisStroke} tickLine={false} />
                    <YAxis
                      fontSize={11}
                      stroke={axisStroke}
                      tickLine={false}
                      width={48}
                      tickFormatter={(value) => compactNumber(value, numberLocale)}
                    />
                    <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: tooltipStyle.color }} formatter={(value) => currency(value, numberLocale)} />
                    <Legend wrapperStyle={{ color: axisStroke, fontSize: 11 }} />
                    <Bar dataKey="income" name={t("finance.totalIncome")} fill="#16a34a" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expense" name={t("finance.totalExpense")} fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title={t("finance.costBreakdown")}>
              {breakdown.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">{t("finance.noData")}</p>
              ) : (
                <div className="h-60 sm:h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={breakdown} dataKey="value" nameKey="name" outerRadius={90} stroke="none">
                        {breakdown.map((_, index) => (
                          <Cell key={index} fill={palette[index % palette.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: tooltipStyle.color }} formatter={(value) => currency(value, numberLocale)} />
                      <Legend wrapperStyle={{ color: axisStroke, fontSize: 11 }} />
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
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-2 font-medium">{t("fields.batch")}</th>
                      <th className="py-2 text-right font-medium">{t("common.total")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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

          {true && <MetricsPanel />}

          <div>
            <TabBar tabs={resourceTabs.finance} active={tab} onChange={setTab} />
            <ResourceManager resourceKey={tab} onMutate={handleMutate} />
          </div>
        </div>
      )}
    </>
  );
}
