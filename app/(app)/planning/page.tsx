"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useI18n } from "@/lib/i18n/provider";
import { useTheme } from "@/lib/theme";
import {
  bep,
  calculatePlanning,
  projectionByCommodity,
  roi,
  type LayerPlanningInput,
  type MeatPlanningInput,
  type PlanningCommodity,
  type PlanningInput,
} from "@/lib/finance";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/field";
import { TabBar } from "@/components/ui/tab-bar";
import { compactNumber, currency, numberLabel } from "@/lib/utils";

type Tab = "calculator" | "simulation" | "projection" | "bepRoi";

interface MeatForm {
  population: number;
  feedPerHeadKg: number;
  feedPrice: number;
  cycleDays: number;
  averageWeightKg: number;
  salePricePerKg: number;
  otherCost: number;
  mortalityRate: number;
  cullingRate: number;
}

interface LayerForm {
  population: number;
  feedPerHeadKg: number;
  feedPrice: number;
  cycleDays: number;
  hdpPercent: number;
  eggWeightG: number;
  salePricePerKgEgg: number;
  otherCost: number;
  mortalityRate: number;
  cullingRate: number;
  badEggRate: number;
}

const initialMeat: Record<"broiler" | "jantan", MeatForm> = {
  broiler: {
    population: 5000,
    feedPerHeadKg: 0.12,
    feedPrice: 9500,
    cycleDays: 35,
    averageWeightKg: 2.1,
    salePricePerKg: 28000,
    otherCost: 3000000,
    mortalityRate: 3,
    cullingRate: 1,
  },
  jantan: {
    population: 3000,
    feedPerHeadKg: 0.11,
    feedPrice: 9500,
    cycleDays: 60,
    averageWeightKg: 1.4,
    salePricePerKg: 32000,
    otherCost: 2500000,
    mortalityRate: 4,
    cullingRate: 1.5,
  },
};

const initialLayer: LayerForm = {
  population: 2000,
  feedPerHeadKg: 0.115,
  feedPrice: 9500,
  cycleDays: 30,
  hdpPercent: 88,
  eggWeightG: 62,
  salePricePerKgEgg: 28000,
  otherCost: 3500000,
  mortalityRate: 0.8,
  cullingRate: 0.4,
  badEggRate: 2,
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
    <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/40">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold">{value}</p>
    </div>
  );
}

export default function PlanningPage() {
  const { t } = useI18n();
  const { theme } = useTheme();
  const [tab, setTab] = useState<Tab>("calculator");
  const [commodity, setCommodity] = useState<PlanningCommodity>("broiler");
  const [meat, setMeat] = useState(initialMeat);
  const [layer, setLayer] = useState(initialLayer);
  const [priceChange, setPriceChange] = useState(0);
  const [scenario, setScenario] = useState<"conservative" | "base" | "optimistic">("base");
  const [fixedCost, setFixedCost] = useState(10000000);
  const [variableCost, setVariableCost] = useState(15000);
  const [pricePerUnit, setPricePerUnit] = useState(28000);
  const [units, setUnits] = useState(2000);
  const [investment, setInvestment] = useState(80000000);

  const n = (value: number | null | undefined) =>
    value === null || value === undefined ? t("common.noData") : numberLabel(value);
  const money = (value: number) => currency(value);
  const axisStroke = theme === "dark" ? "#64748b" : "#94a3b8";
  const tooltipStyle = {
    backgroundColor: theme === "dark" ? "#0f172a" : "#ffffff",
    border: `1px solid ${theme === "dark" ? "#1e293b" : "#e2e8f0"}`,
    borderRadius: 8,
    color: theme === "dark" ? "#e2e8f0" : "#0f172a",
    fontSize: 12,
  };

  const baseInput: PlanningInput = useMemo(() => {
    if (commodity === "layer") return { commodity: "layer", ...layer };
    return { commodity, ...meat[commodity] };
  }, [commodity, layer, meat]);

  const factors =
    scenario === "conservative"
      ? { feed: 1.1, price: 0.9, loss: 1.5 }
      : scenario === "optimistic"
        ? { feed: 0.95, price: 1.08, loss: 0.7 }
        : { feed: 1, price: 1, loss: 1 };

  const simulatedInput: PlanningInput = useMemo(() => {
    if (baseInput.commodity === "layer") {
      return {
        ...baseInput,
        feedPrice: baseInput.feedPrice * factors.feed,
        salePricePerKgEgg: baseInput.salePricePerKgEgg * (1 + priceChange / 100) * factors.price,
        mortalityRate: baseInput.mortalityRate * factors.loss,
        cullingRate: (baseInput.cullingRate ?? 0) * factors.loss,
        badEggRate: Math.min(100, (baseInput.badEggRate ?? 0) * factors.loss),
      };
    }
    return {
      ...baseInput,
      feedPrice: baseInput.feedPrice * factors.feed,
      salePricePerKg: baseInput.salePricePerKg * (1 + priceChange / 100) * factors.price,
      mortalityRate: baseInput.mortalityRate * factors.loss,
      cullingRate: (baseInput.cullingRate ?? 0) * factors.loss,
    };
  }, [baseInput, factors.feed, factors.loss, factors.price, priceChange]);

  const result = useMemo(() => calculatePlanning(baseInput), [baseInput]);
  const simulated = useMemo(() => calculatePlanning(simulatedInput), [simulatedInput]);
  const projected = useMemo(() => projectionByCommodity(baseInput, priceChange), [baseInput, priceChange]);
  const breakEven = bep(fixedCost, pricePerUnit, variableCost);
  const bepProfit = pricePerUnit * units - fixedCost - variableCost * units;

  const updateMeat = (key: keyof MeatForm) => (value: number) => {
    if (commodity === "layer") return;
    setMeat((current) => ({
      ...current,
      [commodity]: { ...current[commodity], [key]: value },
    }));
  };
  const updateLayer = (key: keyof LayerForm) => (value: number) => {
    setLayer((current) => ({ ...current, [key]: value }));
  };

  const tabs = [
    { key: "calculator", labelKey: "planning.calculator" },
    { key: "simulation", labelKey: "planning.simulation" },
    { key: "projection", labelKey: "planning.projection" },
    { key: "bepRoi", labelKey: "planning.bepRoi" },
  ];

  const isMeat = commodity !== "layer";
  const meatInput = isMeat ? (baseInput as MeatPlanningInput) : null;
  const layerInput = !isMeat ? (baseInput as LayerPlanningInput) : null;

  return (
    <>
      <header className="mb-4">
        <h1 className="text-lg font-semibold sm:text-xl">{t("planning.title")}</h1>
        <p className="text-sm text-slate-500">{t("planning.subtitle")}</p>
      </header>
      <TabBar tabs={tabs} active={tab} onChange={(key) => setTab(key as Tab)} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t("planning.assumptions")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>{t("planning.commodity")}</Label>
              <Select value={commodity} onChange={(event) => setCommodity(event.target.value as PlanningCommodity)}>
                <option value="layer">{t("options.layer")}</option>
                <option value="broiler">{t("options.broiler")}</option>
                <option value="jantan">{t("options.pejantan")}</option>
              </Select>
              <p className="mt-1 text-[11px] text-slate-500">
                {isMeat ? t("planning.meatNote") : t("planning.layerNote")}
              </p>
            </div>

            <NumberField label={t("planning.population")} value={baseInput.population} onChange={isMeat ? updateMeat("population") : updateLayer("population")} />
            <NumberField label={t("planning.feedPerHead")} value={baseInput.feedPerHeadKg} onChange={isMeat ? updateMeat("feedPerHeadKg") : updateLayer("feedPerHeadKg")} />
            <NumberField label={t("planning.feedPrice")} value={baseInput.feedPrice} onChange={isMeat ? updateMeat("feedPrice") : updateLayer("feedPrice")} />
            <NumberField label={t("planning.cycleDays")} value={baseInput.cycleDays} onChange={isMeat ? updateMeat("cycleDays") : updateLayer("cycleDays")} />

            {meatInput && (
              <>
                <NumberField label={t("planning.averageWeight")} value={meatInput.averageWeightKg} onChange={updateMeat("averageWeightKg")} />
                <NumberField label={t("planning.salePrice")} value={meatInput.salePricePerKg} onChange={updateMeat("salePricePerKg")} />
              </>
            )}
            {layerInput && (
              <>
                <NumberField label={t("planning.hdp")} value={layerInput.hdpPercent} onChange={updateLayer("hdpPercent")} />
                <NumberField label={t("planning.eggWeightG")} value={layerInput.eggWeightG} onChange={updateLayer("eggWeightG")} />
                <NumberField label={t("planning.eggPriceKg")} value={layerInput.salePricePerKgEgg} onChange={updateLayer("salePricePerKgEgg")} />
                <NumberField label={t("planning.badEggRate")} value={layerInput.badEggRate ?? 0} onChange={updateLayer("badEggRate")} />
              </>
            )}

            <NumberField label={t("planning.otherCost")} value={baseInput.otherCost} onChange={isMeat ? updateMeat("otherCost") : updateLayer("otherCost")} />
            <NumberField label={t("planning.mortalityRate")} value={baseInput.mortalityRate} onChange={isMeat ? updateMeat("mortalityRate") : updateLayer("mortalityRate")} />
            <NumberField label={t("planning.cullingRate")} value={baseInput.cullingRate ?? 0} onChange={isMeat ? updateMeat("cullingRate") : updateLayer("cullingRate")} />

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

        <div className="space-y-4">
          <Card title={t("planning.result")}>
            <div className="grid gap-3 sm:grid-cols-2">
              {tab === "calculator" && result.commodity !== "layer" && (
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
                  <Result label={t("planning.hppPerKg")} value={money(result.hppPerKg)} />
                  <Result label={t("planning.fcr")} value={n(result.fcr)} />
                  <Result label={t("metrics.rc")} value={n(result.rc)} />
                </>
              )}
              {tab === "calculator" && result.commodity === "layer" && (
                <>
                  <Result label={t("planning.survivors")} value={`${n(result.survivors)} ${t("dashboard.heads")}`} />
                  <Result label={t("planning.henDays")} value={n(result.henDays)} />
                  <Result label={t("planning.feedKg")} value={`${n(result.feedKg)} ${t("dashboard.kg")}`} />
                  <Result label={t("planning.feedCost")} value={money(result.feedCost)} />
                  <Result label={t("planning.totalCost")} value={money(result.totalCost)} />
                  <Result label={t("planning.totalEggs")} value={n(result.totalEggs)} />
                  <Result label={t("planning.saleableEggs")} value={n(result.saleableEggs)} />
                  <Result label={t("planning.eggMassKg")} value={`${n(result.eggMassKg)} ${t("dashboard.kg")}`} />
                  <Result label={t("planning.revenue")} value={money(result.revenue)} />
                  <Result label={t("planning.profit")} value={money(result.profit)} />
                  <Result label={t("planning.margin")} value={`${n(result.margin)}%`} />
                  <Result label={t("planning.roi")} value={`${n(result.roi)}%`} />
                  <Result label={t("planning.hppPerKg")} value={money(result.hppPerKgEgg)} />
                  <Result label={t("planning.hppPerEgg")} value={money(result.hppPerEgg)} />
                  <Result label={t("planning.layerFcr")} value={n(result.layerFcr)} />
                  <Result label={t("metrics.rc")} value={n(result.rc)} />
                </>
              )}

              {tab === "simulation" && (
                <>
                  <Result label={t("planning.revenue")} value={`${money(result.revenue)} → ${money(simulated.revenue)}`} />
                  <Result label={t("planning.profit")} value={`${money(result.profit)} → ${money(simulated.profit)}`} />
                  <Result label={t("planning.margin")} value={`${n(result.margin)}% → ${n(simulated.margin)}%`} />
                  <Result label={t("planning.roi")} value={`${n(result.roi)}% → ${n(simulated.roi)}%`} />
                  <Result label={t("planning.feedCost")} value={`${money(result.feedCost)} → ${money(simulated.feedCost)}`} />
                  <Result
                    label={result.commodity === "layer" ? t("planning.eggMassKg") : t("planning.harvestedKg")}
                    value={`${n(result.commodity === "layer" ? result.eggMassKg : result.harvestedKg)} → ${n(simulated.commodity === "layer" ? simulated.eggMassKg : simulated.harvestedKg)} ${t("dashboard.kg")}`}
                  />
                </>
              )}

              {tab === "projection" && (
                <>
                  <Result label={t("planning.survivors")} value={`${n(projected.survivors)} ${t("dashboard.heads")}`} />
                  <Result
                    label={projected.commodity === "layer" ? t("planning.eggMassKg") : t("planning.harvestedKg")}
                    value={`${n(projected.output)} ${t("dashboard.kg")}`}
                  />
                  {projected.commodity === "layer" && (
                    <Result label={t("planning.saleableEggs")} value={n(projected.totalEggs)} />
                  )}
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
                  <Result label={t("planning.profit")} value={money(bepProfit)} />
                  <Result label={t("planning.roi")} value={`${n(roi(investment, bepProfit))}%`} />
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
              <div className="grid gap-3 sm:grid-cols-2">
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
                      {
                        name: projected.commodity === "layer" ? t("planning.eggMassKg") : t("planning.harvestedKg"),
                        value: projected.output,
                      },
                      { name: t("planning.revenue"), value: projected.revenue },
                    ]}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={theme === "dark" ? "#1e293b" : "#e2e8f0"} />
                    <XAxis dataKey="name" fontSize={10} stroke={axisStroke} tickLine={false} />
                    <YAxis
                      fontSize={10}
                      stroke={axisStroke}
                      tickLine={false}
                      width={48}
                      tickFormatter={(value) => compactNumber(value)}
                    />
                    <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: tooltipStyle.color }} formatter={(value) => n(Number(value))} />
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
