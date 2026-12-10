"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  Bell,
  Boxes,
  CalendarDays,
  CircleDollarSign,
  Layers3,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { useDbStatus } from "@/lib/use-db-status";
import { useI18n } from "@/lib/i18n/provider";
import { useAuth } from "@/lib/auth-client";
import { useTheme } from "@/lib/theme";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Loading, SetupNotice, ErrorBanner } from "@/components/ui/states";
import { MetricsPanel } from "@/components/metrics/metrics-panel";
import { compactNumber, currency, dateLabel, errorMessage, monthKey, num, numberLabel, sum } from "@/lib/utils";
import { daysUntil, remainingAmount } from "@/lib/feed";
import type {
  Batch,
  Cage,
  Commodity,
  Expense,
  FeedConsumption,
  Income,
  InventoryItem,
} from "@/lib/types/database";

type Row = Record<string, unknown>;
interface Data {
  batches: Batch[];
  commodities: Commodity[];
  cages: Cage[];
  incomes: Income[];
  expenses: Expense[];
  inventory: InventoryItem[];
  feed: FeedConsumption[];
  movements: Row[];
  vaccinations: Row[];
  harvests: Row[];
  sales: Row[];
  harvestSales: Row[];
  feedPurchases: Row[];
  wallets: Row[];
  transactions: Row[];
}
const empty: Data = {
  batches: [], commodities: [], cages: [], incomes: [], expenses: [],
  inventory: [], feed: [], movements: [], vaccinations: [], harvests: [], sales: [], harvestSales: [], feedPurchases: [],
  wallets: [], transactions: [],
};
const palette = ["#22c55e", "#f59e0b", "#0ea5e9", "#8b5cf6", "#f43f5e"];

function months(count: number, locale: string) {
  const intl = new Intl.DateTimeFormat(locale, { month: "short" });
  const now = new Date();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1);
    return { key: monthKey(date), label: intl.format(date) };
  });
}

function dateOnly(value: unknown) {
  if (value == null || value === "") return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export default function DashboardPage() {
  const { t, locale } = useI18n();
  const { canEdit } = useAuth();
  const { theme } = useTheme();
  const configured = useDbStatus();
  const [data, setData] = useState<Data>(empty);
  const [tab, setTab] = useState<"population" | "production" | "finance">("population");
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
        const [batches, commodities, cages, incomes, expenses, inventory, feed, movements, vaccinations, harvests, sales, harvestSales, feedPurchases, wallets, transactions] =
          await Promise.all([
            apiFetch<Batch[]>("/api/data/batches"),
            apiFetch<Commodity[]>("/api/data/commodities"),
            apiFetch<Cage[]>("/api/data/cages"),
            apiFetch<Income[]>("/api/data/incomes"),
            apiFetch<Expense[]>("/api/data/expenses"),
            apiFetch<InventoryItem[]>("/api/data/inventory_items"),
            apiFetch<FeedConsumption[]>("/api/data/feed_consumption"),
            apiFetch<Row[]>("/api/data/population_movements"),
            apiFetch<Row[]>("/api/data/vaccination_schedules"),
            apiFetch<Row[]>("/api/data/harvests"),
            apiFetch<Row[]>("/api/data/sales"),
            apiFetch<Row[]>("/api/data/harvest_sales"),
            apiFetch<Row[]>("/api/data/feed_purchases"),
            apiFetch<Row[]>("/api/data/wallets"),
            apiFetch<Row[]>("/api/data/financial_transactions"),
          ]);
        setData({ batches, commodities, cages, incomes, expenses, inventory, feed, movements, vaccinations, harvests, sales, harvestSales, feedPurchases, wallets, transactions });
      } catch (cause) {
        setError(errorMessage(cause));
      } finally {
        setLoading(false);
      }
    })();
  }, [configured]);

  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = monthKey(new Date());
  const monthList = useMemo(() => months(5, dateLocale), [dateLocale]);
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
  const legendStyle = { color: isDark ? "#cbd5e1" : "#475569", fontSize: 11 };

  const stats = useMemo(() => {
    const totalPop = sum(data.batches, (r) => r.current_population);
    const initial = sum(data.batches, (r) => r.initial_population);
    const monthHarvests = data.harvests.filter((r) => monthKey(String(r.date ?? "")) === currentMonth);
    const income =
      sum(data.incomes.filter((r) => monthKey(r.date) === currentMonth), (r) => r.amount) +
      sum(data.sales.filter((r) => monthKey(String(r.date ?? "")) === currentMonth), (r) => num(r.net_amount)) +
      sum(
        data.harvestSales.filter((r) => monthKey(String(r.date ?? "")) === currentMonth),
        (r) => num(r.quantity) * num(r.price_per_kg),
      );
    const expense =
      sum(data.expenses.filter((r) => monthKey(r.date) === currentMonth), (r) => r.amount) +
      sum(monthHarvests, (r) => num(r.harvest_cost) + num(r.biaya_angkut));
    const payable = data.feedPurchases
      .filter((r) => String(r.payment_term) === "tempo")
      .reduce((total, r) => total + remainingAmount(r.total, r.paid_amount), 0);
    const feedByUnit = data.inventory
      .filter((item) => item.category === "feed")
      .reduce<Record<string, number>>((acc, item) => {
        const unit = String(item.unit ?? "").trim() || "-";
        acc[unit] = (acc[unit] ?? 0) + num(item.quantity);
        return acc;
      }, {});
    const feedStockLabel =
      Object.entries(feedByUnit)
        .filter(([, qty]) => qty !== 0)
        .map(([unit, qty]) => `${numberLabel(qty, numberLocale)} ${unit}`)
        .join(" + ") || `0`;
    return {
      totalPop,
      active: data.batches.filter((r) => r.status === "active").length,
      commodities: data.commodities.length,
      cages: data.cages.length,
      income,
      expense,
      payable,
      feedStockLabel,
      balance: income - expense,
      popTrend: initial > 0 ? ((totalPop - initial) / initial) * 100 : 0,
    };
  }, [data, currentMonth, numberLocale]);

  const mainCashBalance = useMemo(() => {
    const w = data.wallets.find(
      (x: Row) => String(x.name ?? "").toLowerCase() === "kas utama" || String(x.name ?? "").toLowerCase().includes("kas utama"),
    );
    if (!w) return 0;
    return num(w.opening_balance) + data.transactions
      .filter((t: Row) => t.wallet_id === w.id)
      .reduce((s: number, t: Row) => s + (t.direction === "in" ? num(t.amount) : -num(t.amount)), 0);
  }, [data.wallets, data.transactions]);

  // Monthly population per commodity, accumulated from the movement ledger.
  const populationSeries = useMemo(() => {
    const byBatch = new Map(data.batches.map((b) => [b.id, b.commodity_id]));
    const byCommodity = new Map(data.commodities.map((c) => [c.id, c.name]));
    const names = data.commodities.slice(0, 2).map((c) => c.name);
    return monthList.map((month) => {
      const row: Record<string, string | number> = { name: month.label };
      names.forEach((name) => (row[name] = 0));
      for (const movement of data.movements) {
        const key = String(movement.date ?? "").slice(0, 7);
        if (key > month.key) continue;
        const commodity = byCommodity.get(byBatch.get(String(movement.batch_id)) ?? "") ?? "";
        if (!names.includes(commodity)) continue;
        const delta =
          movement.type === "placement" || movement.type === "transfer_in"
            ? num(movement.quantity)
            : movement.type === "adjustment"
              ? num(movement.quantity)
              : -num(movement.quantity);
        row[commodity] = num(row[commodity]) + delta;
      }
      return row;
    });
  }, [monthList, data.movements, data.batches, data.commodities]);

  const productionSeries = useMemo(
    () =>
      monthList.map((month) => ({
        name: month.label,
        pakan: sum(data.feed.filter((r) => monthKey(r.date) === month.key), (r) => r.quantity_kg),
        telur: sum(
          data.harvests.filter((r) => monthKey(String(r.date ?? "")) === month.key),
          (r) => r.quantity ?? r.net_weight_kg ?? r.birds,
        ),
      })),
    [monthList, data.feed, data.harvests],
  );

  const financeSeries = useMemo(
    () =>
      monthList.map((month) => {
        const harvests = data.harvests.filter((r) => monthKey(String(r.date ?? "")) === month.key);
        return {
          name: month.label,
          pemasukan:
            sum(data.incomes.filter((r) => monthKey(r.date) === month.key), (r) => r.amount) +
            sum(data.sales.filter((r) => monthKey(String(r.date ?? "")) === month.key), (r) => num(r.net_amount)) +
            sum(
              data.harvestSales.filter((r) => monthKey(String(r.date ?? "")) === month.key),
              (r) => num(r.quantity) * num(r.price_per_kg),
            ),
          pengeluaran:
            sum(data.expenses.filter((r) => monthKey(r.date) === month.key), (r) => r.amount) +
            sum(harvests, (r) => num(r.harvest_cost) + num(r.biaya_angkut)),
        };
      }),
    [monthList, data.incomes, data.expenses, data.sales, data.harvests, data.harvestSales],
  );

  const donut = data.commodities
    .map((commodity) => ({
      name: commodity.name,
      value: sum(
        data.batches.filter((batch) => batch.commodity_id === commodity.id),
        (batch) => batch.current_population,
      ),
    }))
    .filter((item) => item.value > 0);

  const activities = useMemo(
    () =>
      [
        ...data.movements.map((r) => {
          const label = t(`options.${String(r.type)}`);
          return {
            date: String(r.date ?? ""),
            text: `${label} · ${numberLabel(num(r.quantity))} ${t("dashboard.heads")}`,
          };
        }),
        ...data.harvests.map((r) => ({ date: String(r.date ?? ""), text: `${t("sections.harvests")} · ${numberLabel(num(r.birds))} ${t("dashboard.heads")}` })),
      ]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 5),
    [data.movements, data.harvests, t],
  );

  const feedDue = data.feedPurchases.filter((row) => {
    if (String(row.payment_term) !== "tempo") return false;
    if (remainingAmount(row.total, row.paid_amount) <= 0) return false;
    const due = daysUntil(row.due_date);
    return due !== null && due >= 0 && due <= 7;
  });
  const feedOverdue = data.feedPurchases.filter((row) => {
    if (String(row.payment_term) !== "tempo") return false;
    if (remainingAmount(row.total, row.paid_amount) <= 0) return false;
    const due = daysUntil(row.due_date);
    return due !== null && due < 0;
  });

  const alerts = [
    ...data.inventory
      .filter((item) => item.min_quantity > 0 && num(item.quantity) < num(item.min_quantity))
      .map((item) => `${t("dashboard.alertLowStock")}: ${item.name}`),
    ...data.vaccinations
      .filter((v) => v.status === "pending")
      .slice(0, 2)
      .map((v) => `${t("dashboard.alertVaccination")}: ${String(v.vaccine_name ?? "")}`),
    ...(canEdit && feedOverdue.length > 0
      ? [
          `${t("dashboard.alertFeedOverdue")} · ${currency(
            feedOverdue.reduce(
              (total, row) => total + remainingAmount(row.total, row.paid_amount),
              0,
            ),
            numberLocale,
          )}`,
        ]
      : []),
    ...(canEdit && feedDue.length > 0
      ? [
          `${t("dashboard.alertFeedDue")} · ${currency(
            feedDue.reduce(
              (total, row) => total + remainingAmount(row.total, row.paid_amount),
              0,
            ),
            numberLocale,
          )}`,
        ]
      : []),
  ];

  const upcoming = data.vaccinations
    .filter((v) => String(v.scheduled_date ?? "") >= today)
    .sort((a, b) => String(a.scheduled_date).localeCompare(String(b.scheduled_date)))
    .slice(0, 3);

  if (configured === null) return <Loading />;
  if (!configured) return <SetupNotice />;

  return (
    <div className="min-w-0 text-slate-900 dark:text-slate-100">
      <header className="mb-4">
        <h1 className="truncate text-lg font-semibold sm:text-xl">{t("dashboard.title")}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dashboard.subtitle")}</p>
      </header>

      {error && <ErrorBanner message={error} />}
      {loading ? (
        <Loading />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <StatCard label={t("dashboard.totalPopulation")} value={`${numberLabel(stats.totalPop, numberLocale)} ${t("dashboard.heads")}`} sub={`${stats.commodities} ${t("dashboard.commodityCount")}`} trend={stats.popTrend} icon={Users} tone="green" />
            <StatCard label={t("dashboard.activeBatches")} value={`${numberLabel(stats.active, numberLocale)} Batch`} sub={t("dashboard.allCages")} icon={Layers3} tone="blue" />
            <StatCard label={t("dashboard.totalFeedStock")} value={stats.feedStockLabel} sub={t("sections.feedStock")} icon={Boxes} tone="amber" />
            <StatCard label={t("dashboard.monthlyIncome")} value={currency(stats.income, numberLocale)} sub={monthList[monthList.length - 1].label} icon={Wallet} tone="violet" />
            <StatCard label={t("dashboard.monthlyExpense")} value={currency(stats.expense, numberLocale)} sub={monthList[monthList.length - 1].label} icon={CircleDollarSign} tone="amber" />
            <StatCard label={t("dashboard.cashBalance")} value={currency(mainCashBalance, numberLocale)} sub={t("sections.wallets")} icon={Wallet} tone="green" />
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-3">
            <Card title={t("dashboard.performanceTitle")} className="min-w-0 lg:col-span-2">
              <div className="mb-3 inline-flex max-w-full overflow-x-auto rounded-lg bg-slate-100 p-1 text-xs dark:bg-slate-800/70">
                {(["population", "production", "finance"] as const).map((key) => (
                  <button
                    key={key}
                    onClick={() => setTab(key)}
                    className={`shrink-0 rounded-md px-3 py-1.5 transition ${
                      tab === key
                        ? "bg-brand-600 text-white"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {t(`dashboard.tab${key[0].toUpperCase()}${key.slice(1)}`)}
                  </button>
                ))}
              </div>
              <div className="h-56 sm:h-64">
                {tab === "population" && (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={populationSeries}>
                      <defs>
                        <linearGradient id="pop" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#22c55e" stopOpacity={0.35} />
                          <stop offset="100%" stopColor="#22c55e" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                      <XAxis dataKey="name" fontSize={11} stroke={axisStroke} tickLine={false} />
                      <YAxis
                        fontSize={11}
                        stroke={axisStroke}
                        tickLine={false}
                        width={44}
                        tickFormatter={(value) => numberLabel(value, numberLocale)}
                      />
                      <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: tooltipStyle.color }} />
                      <Legend wrapperStyle={legendStyle} />
                      {data.commodities.slice(0, 2).map((commodity, index) => (
                        <Area key={commodity.id} type="monotone" dataKey={commodity.name} stroke={palette[index]} fill={index === 0 ? "url(#pop)" : "transparent"} strokeWidth={2} />
                      ))}
                    </AreaChart>
                  </ResponsiveContainer>
                )}
                {tab === "production" && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={productionSeries}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                      <XAxis dataKey="name" fontSize={11} stroke={axisStroke} tickLine={false} />
                      <YAxis
                        fontSize={11}
                        stroke={axisStroke}
                        tickLine={false}
                        width={44}
                        tickFormatter={(value) => numberLabel(value, numberLocale)}
                      />
                      <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: tooltipStyle.color }} />
                      <Legend wrapperStyle={legendStyle} />
                      <Bar dataKey="pakan" name={t("dashboard.feedTrend")} fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="telur" name={t("sections.eggProduction")} fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
                {tab === "finance" && (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={financeSeries}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                      <XAxis dataKey="name" fontSize={11} stroke={axisStroke} tickLine={false} />
                      <YAxis
                        fontSize={11}
                        stroke={axisStroke}
                        tickLine={false}
                        width={52}
                        tickFormatter={(value) => compactNumber(value, numberLocale)}
                      />
                      <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: tooltipStyle.color }} formatter={(value) => currency(value, numberLocale)} />
                      <Legend wrapperStyle={legendStyle} />
                      <Line type="monotone" dataKey="pemasukan" stroke="#22c55e" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="pengeluaran" stroke="#f59e0b" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>

            <Card title={t("dashboard.populationByCommodity")} className="min-w-0">
              {donut.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">{t("dashboard.noData")}</p>
              ) : (
                <>
                  <div className="relative h-40 sm:h-44">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={donut} dataKey="value" nameKey="name" innerRadius={52} outerRadius={76} stroke="none">
                          {donut.map((_, index) => <Cell key={index} fill={palette[index % palette.length]} />)}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: tooltipStyle.color }} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                      <div>
                        <p className="text-xl font-bold text-slate-900 dark:text-white">{numberLabel(stats.totalPop, numberLocale)}</p>
                        <p className="text-[11px] text-slate-500">{t("dashboard.heads")}</p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {donut.map((item, index) => (
                      <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 items-center gap-2 text-slate-600 dark:text-slate-300">
                          <span className="size-2 shrink-0 rounded-full" style={{ background: palette[index % palette.length] }} />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="shrink-0 text-slate-500 dark:text-slate-400">
                          {stats.totalPop > 0 ? numberLabel((item.value / stats.totalPop) * 100, numberLocale) : 0}%
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Card>
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-3">
            <Card title={t("dashboard.financialSummary")} className="min-w-0">
              <p className="text-2xl font-bold text-slate-900 sm:text-3xl dark:text-white">{currency(stats.balance, numberLocale)}</p>
              <p className="mt-1 text-xs text-slate-500">{t("dashboard.balanceThisMonth")}</p>
              <div className="mt-4 space-y-2.5 border-t border-slate-200 pt-3 text-sm dark:border-slate-800">
                <div className="flex justify-between gap-2"><span className="text-slate-500 dark:text-slate-400">{t("dashboard.monthlyIncome")}</span><span className="font-medium text-brand-700 dark:text-brand-400">{currency(stats.income, numberLocale)}</span></div>
                <div className="flex justify-between gap-2"><span className="text-slate-500 dark:text-slate-400">{t("dashboard.monthlyExpense")}</span><span className="font-medium text-amber-700 dark:text-amber-400">{currency(stats.expense, numberLocale)}</span></div>
                {canEdit && (
                  <div className="flex justify-between gap-2"><span className="text-slate-500 dark:text-slate-400">{t("dashboard.payable")}</span><span className="font-medium text-red-600 dark:text-red-400">{currency(stats.payable, numberLocale)}</span></div>
                )}
              </div>
            </Card>

            <Card title={t("dashboard.recentActivity")} action={canEdit ? <Link href="/report" className="text-xs text-brand-700 hover:underline dark:text-brand-400">{t("dashboard.seeAll")} →</Link> : undefined} className="min-w-0">
              {activities.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  <Activity className="mx-auto mb-2 size-8 text-slate-300 dark:text-slate-600" />
                  {t("dashboard.noActivity")}
                </div>
              ) : (
                <div className="space-y-2">
                  {activities.map((item, index) => (
                    <div key={index} className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400"><Activity className="size-3.5" /></span>
                      <div className="min-w-0 flex-1"><p className="truncate text-slate-700 dark:text-slate-200">{item.text}</p><p className="text-[10px] text-slate-500">{dateLabel(item.date, dateLocale)}</p></div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title={t("dashboard.attention")} action={<AlertTriangle className="size-4 text-amber-500" />} className="min-w-0">
              {alerts.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  <span className="mx-auto mb-2 grid size-9 place-items-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400">✓</span>
                  {t("dashboard.noAlerts")}
                </div>
              ) : (
                <div className="space-y-2">
                  {alerts.map((alert, index) => (
                    <div key={index} className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
                      <AlertTriangle className="size-4 shrink-0" />{alert}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-3">
            <Card title={t("dashboard.batchList")} action={<Link href="/livestock-data" className="text-xs text-brand-700 hover:underline dark:text-brand-400">{t("dashboard.seeAll")} →</Link>} className="min-w-0 lg:col-span-2">
              <div className="-mx-1 overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="border-b border-slate-200 text-[10px] uppercase text-slate-500 dark:border-slate-800">
                    <tr><th className="px-1 py-2">{t("common.code")}</th><th className="px-1">{t("fields.commodity")}</th><th className="px-1">{t("fields.cage")}</th><th className="px-1">{t("fields.startDate")}</th><th className="px-1">{t("dashboard.totalPopulation")}</th><th className="px-1">{t("dashboard.ageDays")}</th><th className="px-1">{t("common.status")}</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.batches.slice(0, 5).map((batch) => {
                      const ageEnd = batch.status === "harvested" && batch.end_date ? dateOnly(batch.end_date) : dateOnly(new Date());
                      const age = Math.max(0, Math.round((new Date(ageEnd).getTime() - new Date(dateOnly(batch.start_date)).getTime()) / 86400000));
                      const commodity = data.commodities.find((c) => c.id === batch.commodity_id)?.name ?? "-";
                      const cage = data.cages.find((c) => c.id === batch.cage_id)?.name ?? "-";
                      return (
                        <tr key={batch.id} className="text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40">
                          <td className="whitespace-nowrap px-1 py-2 font-medium text-slate-900 dark:text-white">{batch.code}</td><td className="whitespace-nowrap px-1">{commodity}</td><td className="whitespace-nowrap px-1">{cage}</td>
                          <td className="whitespace-nowrap px-1">{dateLabel(batch.start_date, dateLocale)}</td><td className="px-1">{numberLabel(batch.current_population, numberLocale)}</td><td className="whitespace-nowrap px-1">{age} hr</td>
                          <td className="px-1"><Badge tone={batch.status === "active" ? "green" : "slate"}>{t(`options.${batch.status}`)}</Badge></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {data.batches.length === 0 && <p className="py-6 text-center text-slate-500">{t("dashboard.noData")}</p>}
              </div>
            </Card>

            <Card title={t("dashboard.upcomingSchedule")} action={<Link href="/livestock-health" className="text-xs text-brand-700 hover:underline dark:text-brand-400">{t("dashboard.seeAll")} →</Link>} className="min-w-0">
              {upcoming.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  <CalendarDays className="mx-auto mb-2 size-8 text-slate-300 dark:text-slate-600" />{t("dashboard.noSchedule")}
                </div>
              ) : (
                <div className="space-y-2">
                  {upcoming.map((item, index) => (
                    <div key={index} className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                      <span className="grid size-8 shrink-0 place-items-center rounded-md bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"><Bell className="size-4" /></span>
                      <div className="min-w-0 flex-1"><p className="truncate text-xs text-slate-700 dark:text-slate-200">{String(item.vaccine_name ?? "")}</p><p className="text-[10px] text-slate-500">{dateLabel(item.scheduled_date, dateLocale)}</p></div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {false && <MetricsPanel />}
        </div>
      )}
      <div className="mt-4 flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-600">
        <span>MAJUJAYAFARM</span>
        <span>© 2026</span>
      </div>
    </div>
  );
}
