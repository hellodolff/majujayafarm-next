import * as M from "./metrics";

export type PlanningCommodity = "layer" | "broiler" | "jantan";

export function hpp(totalCost: number, harvestedKg: number) {
  return M.hppPerUnit(totalCost, harvestedKg).value ?? 0;
}

export function bep(fixedCost: number, pricePerUnit: number, variableCost: number) {
  const units = M.bepUnits(fixedCost, pricePerUnit, variableCost).value ?? 0;
  return { units, revenue: units * pricePerUnit, contribution: pricePerUnit - variableCost };
}

export function roi(investment: number, profit: number) {
  return M.returnOnInvestment(profit, investment).value ?? 0;
}

export function rcRatio(revenue: number, cost: number) {
  return M.rcRatio(revenue, cost).value ?? 0;
}

interface BasePlanningInput {
  population: number;
  feedPerHeadKg: number; // kg per head per day
  feedPrice: number; // per kg
  cycleDays: number;
  otherCost: number;
  mortalityRate: number; // %
  cullingRate?: number; // %
}

export interface MeatPlanningInput extends BasePlanningInput {
  commodity: "broiler" | "jantan";
  averageWeightKg: number;
  salePricePerKg: number;
}

export interface LayerPlanningInput extends BasePlanningInput {
  commodity: "layer";
  hdpPercent: number; // hen-day production %
  eggWeightG: number; // average egg weight, grams
  salePricePerKgEgg: number; // price per kg egg mass
  badEggRate?: number; // % not saleable
}

export type PlanningInput = MeatPlanningInput | LayerPlanningInput;

export interface MeatPlanningResult {
  commodity: "broiler" | "jantan";
  survivors: number;
  feedKg: number;
  feedCost: number;
  totalCost: number;
  harvestedKg: number;
  revenue: number;
  profit: number;
  margin: number;
  roi: number;
  rc: number;
  depopulation: number;
  hppPerKg: number;
  fcr: number | null;
}

export interface LayerPlanningResult {
  commodity: "layer";
  survivors: number;
  henDays: number;
  feedKg: number;
  feedCost: number;
  totalCost: number;
  totalEggs: number;
  saleableEggs: number;
  eggMassKg: number;
  revenue: number;
  profit: number;
  margin: number;
  roi: number;
  rc: number;
  depopulation: number;
  hppPerKgEgg: number;
  hppPerEgg: number;
  layerFcr: number | null;
  hdpPercent: number;
}

export type PlanningResult = MeatPlanningResult | LayerPlanningResult;

function lossRate(input: BasePlanningInput) {
  return Math.max(0, input.mortalityRate) + Math.max(0, input.cullingRate ?? 0);
}

function avgPopulation(input: BasePlanningInput) {
  // Planning estimate: average live population over the cycle, assuming losses spread evenly.
  const loss = lossRate(input) / 100;
  const end = Math.max(0, input.population * (1 - loss));
  return (Math.max(0, input.population) + end) / 2;
}

export function calculateMeat(input: MeatPlanningInput): MeatPlanningResult {
  const loss = lossRate(input);
  const survivors = Math.max(0, input.population) * (1 - loss / 100);
  const feedKg = Math.max(0, input.population) * Math.max(0, input.feedPerHeadKg) * Math.max(0, input.cycleDays);
  const feedCost = feedKg * Math.max(0, input.feedPrice);
  const totalCost = feedCost + Math.max(0, input.otherCost);
  const harvestedKg = Math.max(0, survivors) * Math.max(0, input.averageWeightKg);
  const revenue = harvestedKg * Math.max(0, input.salePricePerKg);
  const profit = revenue - totalCost;
  const fcrMetric = M.fcr(feedKg, harvestedKg);
  return {
    commodity: input.commodity,
    survivors,
    feedKg,
    feedCost,
    totalCost,
    harvestedKg,
    revenue,
    profit,
    margin: M.grossMargin(revenue, profit).value ?? 0,
    roi: roi(totalCost, profit),
    rc: rcRatio(revenue, totalCost),
    depopulation: loss,
    hppPerKg: M.hppPerUnit(totalCost, harvestedKg).value ?? 0,
    fcr: fcrMetric.value,
  };
}

export function calculateLayer(input: LayerPlanningInput): LayerPlanningResult {
  const loss = lossRate(input);
  const survivors = Math.max(0, input.population) * (1 - loss / 100);
  const henDaysValue = avgPopulation(input) * Math.max(0, input.cycleDays);
  const feedKg = avgPopulation(input) * Math.max(0, input.feedPerHeadKg) * Math.max(0, input.cycleDays);
  const feedCost = feedKg * Math.max(0, input.feedPrice);
  const totalCost = feedCost + Math.max(0, input.otherCost);
  const totalEggs = henDaysValue * (Math.max(0, input.hdpPercent) / 100);
  const bad = Math.min(100, Math.max(0, input.badEggRate ?? 0));
  const saleableEggs = totalEggs * (1 - bad / 100);
  const eggMassKg = M.eggMassKg(saleableEggs, Math.max(0, input.eggWeightG));
  const revenue = eggMassKg * Math.max(0, input.salePricePerKgEgg);
  const profit = revenue - totalCost;
  const fcrMetric = M.layerFcr(feedKg, eggMassKg);
  return {
    commodity: "layer",
    survivors,
    henDays: henDaysValue,
    feedKg,
    feedCost,
    totalCost,
    totalEggs,
    saleableEggs,
    eggMassKg,
    revenue,
    profit,
    margin: M.grossMargin(revenue, profit).value ?? 0,
    roi: roi(totalCost, profit),
    rc: rcRatio(revenue, totalCost),
    depopulation: loss,
    hppPerKgEgg: M.hppPerUnit(totalCost, eggMassKg).value ?? 0,
    hppPerEgg: M.hppPerUnit(totalCost, saleableEggs).value ?? 0,
    layerFcr: fcrMetric.value,
    hdpPercent: Math.max(0, input.hdpPercent),
  };
}

export function calculatePlanning(input: PlanningInput): PlanningResult {
  return input.commodity === "layer" ? calculateLayer(input) : calculateMeat(input);
}

// Backward-compatible exports used by existing planning UI; defaults to broiler.
export interface CalculatorInput {
  population: number;
  feedPerHeadKg: number;
  feedPrice: number;
  cycleDays: number;
  averageWeightKg: number;
  salePricePerKg: number;
  otherCost: number;
  mortalityRate: number;
  cullingRate?: number;
}

export function calculate(input: CalculatorInput) {
  const result = calculateMeat({ ...input, commodity: "broiler" });
  return {
    survivors: result.survivors,
    feedKg: result.feedKg,
    feedCost: result.feedCost,
    totalCost: result.totalCost,
    harvestedKg: result.harvestedKg,
    revenue: result.revenue,
    profit: result.profit,
    margin: result.margin,
    roi: result.roi,
    rc: result.rc,
    depopulation: result.depopulation,
  };
}

export function projection(
  population: number,
  survivalRate: number,
  averageWeightKg: number,
  pricePerKg: number,
) {
  const survivors = population * (survivalRate / 100);
  const kg = survivors * averageWeightKg;
  return { survivors, kg, revenue: kg * pricePerKg };
}

export function projectionByCommodity(input: PlanningInput, priceChangePercent = 0) {
  if (input.commodity === "layer") {
    const adjusted: LayerPlanningInput = {
      ...input,
      salePricePerKgEgg: input.salePricePerKgEgg * (1 + priceChangePercent / 100),
    };
    const r = calculateLayer(adjusted);
    return {
      commodity: "layer" as const,
      survivors: r.survivors,
      output: r.eggMassKg,
      outputUnit: "kg" as const,
      revenue: r.revenue,
      totalEggs: r.saleableEggs,
    };
  }
  const adjusted: MeatPlanningInput = {
    ...input,
    salePricePerKg: input.salePricePerKg * (1 + priceChangePercent / 100),
  };
  const r = calculateMeat(adjusted);
  return {
    commodity: input.commodity,
    survivors: r.survivors,
    output: r.harvestedKg,
    outputUnit: "kg" as const,
    revenue: r.revenue,
    totalEggs: 0,
  };
}
