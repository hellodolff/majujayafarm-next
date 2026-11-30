import * as M from "./metrics";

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
  const lossRate = input.mortalityRate + (input.cullingRate ?? 0);
  const survivors = input.population * (1 - lossRate / 100);
  const feedKg = input.population * input.feedPerHeadKg * input.cycleDays;
  const feedCost = feedKg * input.feedPrice;
  const totalCost = feedCost + input.otherCost;
  const harvestedKg = survivors * input.averageWeightKg;
  const revenue = harvestedKg * input.salePricePerKg;
  const profit = revenue - totalCost;

  return {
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
    depopulation: lossRate,
  };
}
