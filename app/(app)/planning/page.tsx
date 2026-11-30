"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useI18n } from "@/lib/i18n/provider";
import { bep, calculate, projection, roi, type CalculatorInput } from "@/lib/finance";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/field";
import { TabBar } from "@/components/ui/tab-bar";
import { currency, numberLabel } from "@/lib/utils";

type Tab = "calculator" | "simulation" | "projection" | "bepRoi";

const initial: CalculatorInput = {
  population: 5000,
  feedPerHeadKg: 0.12,
  feedPrice: 9500,
  cycleDays: 28,
  averageWeightKg: 2.1,
  salePricePerKg: 28000,
  otherCost: 3000000,
  mortalityRate: 3,
  cullingRate: 1,
};

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <Input
        type="number"
        min={0}
        step="any"
        value={value}
        onChange={(event) => onChange(Number(event.target.value) || 0)}
      />
    </div>
  );
}

function Result({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold">{value}</p>
    </div>
  );
}

export default function PlanningPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("calculator");
  const [input, setInput] = useState(initial);
  const [priceChange, setPriceChange] = useState(0);
  const [scenario, setScenario] = useState<"conservative" | "base" | "optimistic">("base");
  const [fixedCost, setFixedCost] = useState(10000000);
  const [variableCost, setVariableCost] = useState(15000);
  const [pricePerUnit, setPricePerUnit] = useState(28000);
  const [units, setUnits] = useState(2000);
  const [investment, setInvestment] = useState(80000000);

  const n = (value: number) => numberLabel(value);
  const money = (value: number) => currency(value);
  const update = (key: keyof CalculatorInput) => (value: number) =>
    setInput((current) => ({ ...current, [key]: value }));

  const result = calculate(input);
  const factors =
    scenario === "conservative"
      ? { feed: 1.1, price: 0.9, loss: 1.5 }
      : scenario === "optimistic"
        ? { feed: 0.95, price: 1.08, loss: 0.7 }
        : { feed: 1, price: 1, loss: 1 };
  const simulated = calculate({
    ...input,
    feedPrice: input.feedPrice * factors.feed,
    salePricePerKg: input.salePricePerKg * (1 + priceChange / 100) * factors.price,
    mortalityRate: input.mortalityRate * factors.loss,
    cullingRate: (input.cullingRate ?? 0) * factors.loss,
  });
  const projected = projection(
    input.population,
    100 - input.mortalityRate,
    input.averageWeightKg,
    input.salePricePerKg,
  );
  const breakEven = bep(fixedCost, pricePerUnit, variableCost);
  const profit = pricePerUnit * units - fixedCost - variableCost * units;

  const tabs = [
    { key: "calculator", labelKey: "planning.calculator" },
    { key: "simulation", labelKey: "planning.simulation" },
    { key: "projection", labelKey: "planning.projection" },
    { key: "bepRoi", labelKey: "planning.bepRoi" },
  ];

  return (
    <>
      <header className="mb-5">
        <h1 className="text-xl font-semibold">{t("planning.title")}</h1>
        <p className="text-sm text-slate-500">{t("planning.subtitle")}</p>
      </header>
      <TabBar tabs={tabs} active={tab} onChange={(key) => setTab(key as Tab)} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title={t("planning.assumptions")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField label={t("planning.population")} value={input.population} onChange={update("population")} />
            <NumberField label={t("planning.feedPerHead")} value={input.feedPerHeadKg} onChange={update("feedPerHeadKg")} />
            <NumberField label={t("planning.feedPrice")} value={input.feedPrice} onChange={update("feedPrice")} />
            <NumberField label={t("planning.cycleDays")} value={input.cycleDays} onChange={update("cycleDays")} />
            <NumberField label={t("planning.averageWeight")} value={input.averageWeightKg} onChange={update("averageWeightKg")} />
            <NumberField label={t("planning.salePrice")} value={input.salePricePerKg} onChange={update("salePricePerKg")} />
            <NumberField label={t("planning.otherCost")} value={input.otherCost} onChange={update("otherCost")} />
            <NumberField label={t("planning.mortalityRate")} value={input.mortalityRate} onChange={update("mortalityRate")} />
            <NumberField label={t("planning.cullingRate")} value={input.cullingRate ?? 0} onChange={update("cullingRate")} />
            {tab === "simulation" && (
              <div>
                <Label>{t("planning.scenario")}</Label>
                <Select value={scenario} onChange={(event) => setScenario(event.target.value as typeof scenario)}>
                  <option value="conservative">{t("options.conservative")}</option>
                  <option value="base">{t("options.base")}</option>
                  <option value="optimistic">{t("options.optimistic")}</option>
                </Select>
              </div>
            )}
            {(tab === "simulation" || tab === "projection") && (
              <div className="sm:col-span-2">
                <Label>
                  {t("planning.priceChange")}: {priceChange}%
                </Label>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={priceChange}
                  onChange={(event) => setPriceChange(Number(event.target.value))}
                  className="w-full accent-brand-600"
                />
              </div>
            )}
          </div>
        </Card>

        <div className="space-y-5">
          <Card title={t("planning.result")}>
            <div className="grid gap-3 sm:grid-cols-2">
              {tab === "calculator" && (
                <>
                  <Result label={t("planning.survivors")} value={`${n(result.survivors)} ${t("dashboard.heads")}`} />
                  <Result label={t("planning.feedKg")} value={`${n(result.feedKg)} ${t("dashboard.kg")}`} />
                  <Result label={t("planning.feedCost")} value={money(result.feedCost)} />
                  <Result label={t("planning.totalCost")} value={money(result.totalCost)} />
                  <Result label={t("planning.harvestedKg")} value={`${n(result.harvestedKg)} ${t("dashboard.kg")}`} />
                  <Result label={t("planning.revenue")} value={money(result.revenue)} />
                  <Result label={t("planning.profit")} value={money(result.profit)} />
                  <Result label={t("planning.margin")} value={`${n(result.margin)}%`} />
                  <Result label={t("planning.roi")} value={`${n(result.roi)}%`} />
                  <Result label={t("metrics.rc")} value={n(result.rc)} />
                </>
              )}
              {tab === "simulation" && (
                <>
                  <Result label={t("planning.revenue")} value={`${money(result.revenue)} → ${money(simulated.revenue)}`} />
                  <Result label={t("planning.profit")} value={`${money(result.profit)} → ${money(simulated.profit)}`} />
                  <Result label={t("planning.margin")} value={`${n(result.margin)}% → ${n(simulated.margin)}%`} />
                  <Result label={t("planning.roi")} value={`${n(result.roi)}% → ${n(simulated.roi)}%`} />
                </>
              )}
              {tab === "projection" && (
                <>
                  <Result label={t("planning.survivors")} value={`${n(projected.survivors)} ${t("dashboard.heads")}`} />
                  <Result label={t("planning.harvestedKg")} value={`${n(projected.kg)} ${t("dashboard.kg")}`} />
                  <Result label={t("planning.revenue")} value={money(projected.revenue)} />
                  <Result label={t("planning.feedCost")} value={money(result.feedCost)} />
                  <Result label={t("planning.totalCost")} value={money(result.totalCost)} />
                  <Result label={t("planning.profit")} value={money(projected.revenue - result.totalCost)} />
                </>
              )}
              {tab === "bepRoi" && (
                <>
                  <Result label={t("planning.bepUnits")} value={n(breakEven.units)} />
                  <Result label={t("planning.bepRevenue")} value={money(breakEven.revenue)} />
                  <Result label={t("planning.profit")} value={money(profit)} />
                  <Result label={t("planning.roi")} value={`${n(roi(investment, profit))}%`} />
                  <Result
                    label={t("metrics.rc")}
                    value={n(pricePerUnit * units / Math.max(1, fixedCost + variableCost * units))}
                  />
                </>
              )}
            </div>
          </Card>

          {tab === "bepRoi" && (
            <Card title={t("planning.bepRoi")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <NumberField label={t("planning.fixedCost")} value={fixedCost} onChange={setFixedCost} />
                <NumberField label={t("planning.variableCost")} value={variableCost} onChange={setVariableCost} />
                <NumberField label={t("planning.pricePerUnit")} value={pricePerUnit} onChange={setPricePerUnit} />
                <NumberField label={t("planning.population")} value={units} onChange={setUnits} />
                <NumberField label={t("planning.investment")} value={investment} onChange={setInvestment} />
              </div>
            </Card>
          )}

          {tab === "projection" && (
            <Card title={t("planning.projection")}>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { name: t("planning.survivors"), value: projected.survivors },
                      { name: t("planning.harvestedKg"), value: projected.kg },
                      { name: t("planning.revenue"), value: projected.revenue },
                    ]}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" fontSize={10} />
                    <YAxis fontSize={10} />
                    <Tooltip formatter={(value) => n(Number(value))} />
                    <Bar dataKey="value" fill="#16a34a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
