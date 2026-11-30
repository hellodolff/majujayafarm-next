/**
 * Pure calculation engine for poultry metrics.
 * Every ratio returns {value, status, note} so the UI can show
 * "Belum cukup data" instead of a misleading 0.
 */

export type MetricStatus = "ok" | "insufficient_data" | "invalid";

export interface Metric {
  value: number | null;
  status: MetricStatus;
  note?: string;
}

const ok = (value: number): Metric => ({ value, status: "ok" });
const missing = (note?: string): Metric => ({ value: null, status: "insufficient_data", note });
const invalid = (note?: string): Metric => ({ value: null, status: "invalid", note });
const finite = (value: number) => Number.isFinite(value);

export function divide(numerator: number, denominator: number, note?: string): Metric {
  if (!finite(numerator) || !finite(denominator)) return invalid(note);
  if (denominator === 0) return missing(note);
  return ok(numerator / denominator);
}

const scale = (metric: Metric): Metric =>
  metric.value === null ? metric : ok(metric.value * 100);

// ---------------------------------------------------------------- population

export type MovementType =
  | "placement"
  | "doa"
  | "mortality"
  | "culling"
  | "live_sale"
  | "harvest"
  | "transfer_in"
  | "transfer_out"
  | "adjustment";

export interface Movement {
  type: MovementType;
  quantity: number;
  batch_id?: string;
  approved?: boolean;
  date?: string;
}

const inflows = new Set<MovementType>(["placement", "transfer_in"]);
const outflows = new Set<MovementType>([
  "mortality",
  "culling",
  "live_sale",
  "harvest",
  "transfer_out",
]);

export function movementDelta(movement: Movement): number {
  if (inflows.has(movement.type)) return movement.quantity;
  if (outflows.has(movement.type)) return -movement.quantity;
  if (movement.type === "adjustment" && movement.approved) return movement.quantity;
  return 0; // DOA and unapproved adjustments never touch live population
}

export function populationFromMovements(movements: Movement[], batchId?: string): number {
  const rows = batchId ? movements.filter((m) => m.batch_id === batchId) : movements;
  const total = rows.reduce((acc, movement) => acc + movementDelta(movement), 0);
  return Math.max(0, Math.round(total));
}

export function dailyPopulationSeries(
  movements: Movement[],
  from?: string,
  to?: string,
): number[] {
  const rows = movements
    .filter((movement) => Boolean(movement.date))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  if (!rows.length) return [];

  const start = new Date(from ?? String(rows[0].date));
  const end = new Date(to ?? new Date().toISOString().slice(0, 10));
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];

  let population = 0;
  let index = 0;
  const series: number[] = [];
  for (
    const day = new Date(start);
    day <= end;
    day.setDate(day.getDate() + 1)
  ) {
    const key = day.toISOString().slice(0, 10);
    while (index < rows.length && String(rows[index].date).slice(0, 10) <= key) {
      population += movementDelta(rows[index]);
      index += 1;
    }
    series.push(Math.max(0, population));
  }
  return series;
}

export function validateMovement(movement: Movement, currentPopulation: number): string | null {
  if (!finite(movement.quantity)) return "Jumlah tidak valid";
  if (movement.type === "adjustment") {
    if (!movement.approved) return "Penyesuaian memerlukan persetujuan";
  } else if (movement.quantity <= 0) {
    return "Jumlah harus lebih dari nol";
  }
  if (outflows.has(movement.type) && movement.quantity > currentPopulation) {
    return "Jumlah melebihi populasi yang tersedia";
  }
  if (currentPopulation + movementDelta(movement) < 0) {
    return "Populasi tidak boleh negatif";
  }
  return null;
}

export function mortalityRate(deaths: number, birdsPlaced: number): Metric {
  return scale(divide(deaths, birdsPlaced, "Belum ada ayam ditempatkan"));
}
export function doaRate(doa: number, birdsReceived: number): Metric {
  return scale(divide(doa, birdsReceived, "Belum ada DOC/pullet diterima"));
}
export function cullingRate(culled: number, birdsPlaced: number): Metric {
  return scale(divide(culled, birdsPlaced, "Belum ada ayam ditempatkan"));
}
export function depletionRate(deaths: number, culled: number, birdsPlaced: number): Metric {
  return scale(divide(deaths + culled, birdsPlaced, "Belum ada ayam ditempatkan"));
}
export function totalLossRate(
  doa: number,
  deaths: number,
  culled: number,
  birdsReceived: number,
): Metric {
  return scale(divide(doa + deaths + culled, birdsReceived, "Belum ada DOC/pullet diterima"));
}
export function livability(deaths: number, culled: number, birdsPlaced: number): Metric {
  if (!finite(birdsPlaced) || birdsPlaced <= 0) return missing("Belum ada ayam ditempatkan");
  return scale(divide(birdsPlaced - deaths - culled, birdsPlaced));
}
export function dailyMortality(deathsToday: number, populationStartOfDay: number): Metric {
  return scale(divide(deathsToday, populationStartOfDay, "Populasi awal hari tidak tersedia"));
}

// -------------------------------------------------------------------- weight

export function averageWeight(
  totalSampleGram: number,
  sampleCount: number,
  minSamples = 5,
): Metric {
  if (!finite(sampleCount) || sampleCount < minSamples) {
    return missing("Jumlah sampel kurang dari ambang minimum");
  }
  return divide(totalSampleGram, sampleCount, "Jumlah sampel nol");
}

export function adg(avgEndGram: number, avgStartGram: number, days: number): Metric {
  if (!finite(days) || days <= 0) return missing("Interval penimbangan tidak valid");
  return divide(avgEndGram - avgStartGram, days);
}

export function biomassKg(population: number, avgWeightGram: number): number {
  return (population * avgWeightGram) / 1000;
}

export function coefficientOfVariation(sdGram: number, avgGram: number): Metric {
  return scale(divide(sdGram, avgGram, "Bobot rata-rata nol"));
}

export function uniformity(
  sampleWeightsGram: number[],
  avgGram: number,
  lower = 0.9,
  upper = 1.1,
): Metric {
  if (!sampleWeightsGram.length) return missing("Belum ada sampel bobot");
  const inRange = sampleWeightsGram.filter(
    (weight) => weight >= avgGram * lower && weight <= avgGram * upper,
  ).length;
  return scale(divide(inRange, sampleWeightsGram.length));
}

// --------------------------------------------------------------- bird-days

export function birdDays(dailyPopulations: number[]): number {
  return dailyPopulations.reduce((acc, population) => acc + Math.max(0, population), 0);
}
export const henDays = birdDays;

export function feedIntakePerBird(feedKg: number, days: number): Metric {
  return divide(feedKg * 1000, days, "Bird-days/hen-days tidak tersedia");
}
export function waterPerBird(waterLitres: number, days: number): Metric {
  return divide(waterLitres, days, "Bird-days/hen-days tidak tersedia");
}
export function waterFeedRatio(waterLitres: number, feedKg: number): Metric {
  return divide(waterLitres, feedKg, "Pakan terpakai nol");
}
export function stockingDensity(population: number, areaM2: number): Metric {
  return divide(population, areaM2, "Luas lantai efektif tidak tersedia");
}
export function biomassDensity(biomass: number, areaM2: number): Metric {
  return divide(biomass, areaM2, "Luas lantai efektif tidak tersedia");
}

// -------------------------------------------------------- broiler / male FCR

export function fcr(feedKg: number, liveWeightKg: number): Metric {
  return divide(feedKg, liveWeightKg, "Bobot hidup hasil tidak tersedia");
}

export function fcrGain(
  feedKg: number,
  liveOutKg: number,
  finalBiomassKg: number,
  initialBiomassKg: number,
): Metric {
  return divide(
    feedKg,
    liveOutKg + finalBiomassKg - initialBiomassKg,
    "Pertambahan bobot tidak tersedia",
  );
}

export function performanceIndex(
  livabilityPercent: number,
  avgLiveWeightKg: number,
  ageDays: number,
  fcrValue: number,
): Metric {
  if (!finite(ageDays) || ageDays <= 0 || !finite(fcrValue) || fcrValue <= 0) {
    return missing("Umur atau FCR tidak tersedia");
  }
  return divide(livabilityPercent * avgLiveWeightKg * 100, ageDays * fcrValue);
}

// -------------------------------------------------------------------- layer

export function henDayProduction(totalEggs: number, henDayTotal: number): Metric {
  return scale(divide(totalEggs, henDayTotal, "Hen-days tidak tersedia"));
}
export function dailyHenDayProduction(eggsToday: number, liveHens: number): Metric {
  return scale(divide(eggsToday, liveHens, "Populasi ayam hidup tidak tersedia"));
}
export function henHousedProduction(
  totalEggs: number,
  hensPlaced: number,
  days: number,
): Metric {
  if (!finite(days) || days <= 0) return missing("Jumlah hari tidak valid");
  return scale(divide(totalEggs, hensPlaced * days, "Jumlah ayam awal fase tidak tersedia"));
}
export function eggsPerHenHoused(totalEggs: number, hensPlaced: number): Metric {
  return divide(totalEggs, hensPlaced, "Jumlah ayam awal fase tidak tersedia");
}
export function eggWeight(totalGram: number, totalEggs: number): Metric {
  return divide(totalGram, totalEggs, "Jumlah telur nol");
}
export function eggMassKg(totalEggs: number, avgEggGram: number): number {
  return (totalEggs * avgEggGram) / 1000;
}
export function layerFcr(feedKg: number, eggMass: number): Metric {
  return divide(feedKg, eggMass, "Massa telur tidak tersedia");
}
export function feedUtilization(eggMass: number, feedKg: number): Metric {
  return divide(eggMass, feedKg, "Pakan terpakai nol");
}
export function feedPerEgg(feedKg: number, eggs: number, perEggs: number): Metric {
  return divide(feedKg * perEggs, eggs, "Jumlah telur nol");
}
export function badEggRate(badEggs: number, totalEggs: number): Metric {
  return scale(divide(badEggs, totalEggs, "Jumlah telur nol"));
}

// ------------------------------------------------------------------- harvest

export function harvestAverageWeight(liveWeightKg: number, birds: number): Metric {
  return divide(liveWeightKg, birds, "Jumlah ayam dipanen nol");
}
export function shrinkPercent(beforeKg: number, afterKg: number): Metric {
  if (!finite(beforeKg) || beforeKg <= 0) return missing("Bobot sebelum proses tidak tersedia");
  return scale(divide(beforeKg - afterKg, beforeKg));
}
export function grossRevenue(quantity: number, unitPrice: number): number {
  return quantity * unitPrice;
}
export function netRevenue(
  gross: number,
  discount = 0,
  returns = 0,
  deductions = 0,
): number {
  return gross - discount - returns - deductions;
}

// ------------------------------------------------------------------- finance

export interface ProductionCosts {
  chicks: number;
  feed: number;
  health: number;
  labor: number;
  litterSanitation: number;
  utilities: number;
  harvestPackaging: number;
  overheadAllocated: number;
  depreciation: number;
  other: number;
}

export function totalProductionCost(costs: ProductionCosts): number {
  return Object.values(costs).reduce((acc, value) => acc + (finite(value) ? value : 0), 0);
}

export function hppPerUnit(totalCost: number, output: number): Metric {
  return divide(totalCost, output, "Output tidak tersedia");
}
export function cogs(unitCost: number, quantitySold: number): number {
  return unitCost * quantitySold;
}
export function grossProfit(revenue: number, costOfGoodsSold: number): number {
  return revenue - costOfGoodsSold;
}
export function netProfit(
  gross: number,
  operating = 0,
  financeCost = 0,
  tax = 0,
): number {
  return gross - operating - financeCost - tax;
}
export function grossMargin(revenue: number, gross: number): Metric {
  return scale(divide(gross, revenue, "Pendapatan bersih nol"));
}
export function bepUnits(fixedCost: number, price: number, variableCost: number): Metric {
  if (!finite(price) || !finite(variableCost) || price <= variableCost) {
    return invalid("Margin kontribusi tidak positif; BEP tidak tercapai");
  }
  return divide(fixedCost, price - variableCost);
}
export function bepRevenue(fixedCost: number, revenue: number, variableCost: number): Metric {
  const margin = divide(revenue - variableCost, revenue, "Pendapatan nol");
  if (margin.value === null || margin.value <= 0) {
    return invalid("Margin kontribusi tidak positif; BEP tidak tercapai");
  }
  return divide(fixedCost, margin.value);
}
export function returnOnInvestment(profit: number, investment: number): Metric {
  return scale(divide(profit, investment, "Modal investasi tidak tersedia"));
}
export function returnOnProductionCost(profit: number, productionCost: number): Metric {
  return scale(divide(profit, productionCost, "Biaya produksi tidak tersedia"));
}
export function rcRatio(revenue: number, cost: number): Metric {
  return divide(revenue, cost, "Total biaya nol");
}
export function straightLineDepreciation(
  acquisitionCost: number,
  residualValue: number,
  usefulMonths: number,
): Metric {
  if (!finite(usefulMonths) || usefulMonths <= 0) return missing("Umur manfaat tidak valid");
  return divide(acquisitionCost - residualValue, usefulMonths);
}

// ------------------------------------------------------------------ planning

export function requiredPlacement(targetBirds: number, plannedLossRate: number): Metric {
  const loss = plannedLossRate / 100;
  if (!finite(loss) || loss >= 1) return invalid("Rasio kehilangan harus kurang dari 100%");
  return divide(targetBirds, 1 - loss, "Target ayam tidak tersedia");
}

export function estimateFeedByPhases(
  phases: Array<{ birds: number; feedPerBirdKg: number }>,
): number {
  return phases.reduce(
    (acc, phase) => acc + phase.birds * phase.feedPerBirdKg,
    0,
  );
}

export function workingCapital(parts: ProductionCosts): number {
  // Does not include depreciation: it is a non-cash allocation.
  return totalProductionCost({ ...parts, depreciation: 0 });
}

export function initialFunds(
  capex: number,
  working: number,
  contingencyPercent: number,
): number {
  return capex + working * (1 + contingencyPercent / 100);
}

export function metricLabel(status: MetricStatus): string {
  if (status === "ok") return "ok";
  if (status === "invalid") return "invalid";
  return "insufficient_data";
}
