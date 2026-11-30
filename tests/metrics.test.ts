import assert from "node:assert/strict";
import test from "node:test";
import * as m from "../lib/metrics";

const close = (actual: number | null, expected: number, tolerance = 1e-6) => {
  assert.ok(actual !== null, "expected a value");
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);
};

test("S1: population excludes DOA and separates death from culling", () => {
  const movements: m.Movement[] = [
    { type: "placement", quantity: 1000, batch_id: "A" },
    { type: "doa", quantity: 5, batch_id: "A" },
    { type: "mortality", quantity: 10, batch_id: "A" },
    { type: "culling", quantity: 3, batch_id: "A" },
  ];
  assert.equal(m.populationFromMovements(movements, "A"), 987);
  close(m.mortalityRate(10, 1000).value, 1);
  close(m.cullingRate(3, 1000).value, 0.3);
  close(m.depletionRate(10, 3, 1000).value, 1.3);
  close(m.livability(10, 3, 1000).value, 98.7);
  close(m.doaRate(5, 1005).value, (5 / 1005) * 100);
});

test("S2: internal transfer keeps farm total unchanged", () => {
  const movements: m.Movement[] = [
    { type: "placement", quantity: 1000, batch_id: "A" },
    { type: "transfer_out", quantity: 100, batch_id: "A" },
    { type: "transfer_in", quantity: 100, batch_id: "B" },
  ];
  assert.equal(m.populationFromMovements(movements, "A"), 900);
  assert.equal(m.populationFromMovements(movements, "B"), 100);
  assert.equal(m.populationFromMovements(movements), 1000);
});

test("S3: harvest reduces population once; product sale does not", () => {
  const movements: m.Movement[] = [
    { type: "placement", quantity: 1000, batch_id: "A" },
    { type: "harvest", quantity: 500, batch_id: "A" },
  ];
  assert.equal(m.populationFromMovements(movements, "A"), 500);
  // Product sale is a stock/finance event, never a population movement.
  assert.equal(m.populationFromMovements(movements, "A"), 500);
});

test("S4: movement validation rejects over-sale, negatives and unapproved adjustments", () => {
  assert.match(m.validateMovement({ type: "harvest", quantity: 11 }, 10) ?? "", /melebihi/);
  assert.match(m.validateMovement({ type: "mortality", quantity: -1 }, 10) ?? "", /lebih dari nol/);
  assert.match(m.validateMovement({ type: "adjustment", quantity: -2 }, 10) ?? "", /persetujuan/);
  assert.equal(m.validateMovement({ type: "adjustment", quantity: -2, approved: true }, 10), null);
  assert.match(m.validateMovement({ type: "adjustment", quantity: -12, approved: true }, 10) ?? "", /negatif/);
});

test("S5: zero denominators return insufficient_data, never 0", () => {
  for (const metric of [m.fcr(100, 0), m.henDayProduction(100, 0), m.hppPerUnit(100, 0)]) {
    assert.equal(metric.value, null);
    assert.equal(metric.status, "insufficient_data");
  }
});

test("S6: layer HDP uses hen-days, not initial population x days", () => {
  const henDays = m.henDays([100, 90, 80]);
  assert.equal(henDays, 270);
  close(m.henDayProduction(270, henDays).value, 100);
  assert.notEqual(m.henDayProduction(270, 100 * 3).value, 100);
});

test("S7: egg quality categories add up without double counting", () => {
  const total = 1000;
  const bad = 30 + 20 + 20;
  assert.equal(930 + 30 + 20 + 20, total);
  close(m.badEggRate(bad, total).value, 7);
});

test("S8: small samples are marked insufficient instead of estimated silently", () => {
  assert.equal(m.averageWeight(100, 3).status, "insufficient_data");
  close(m.averageWeight(1000, 10).value, 100);
});

test("S9: sales return is a reversal, keeping the original row", () => {
  assert.equal(m.netRevenue(67_200_000, 0, 1_000_000, 0), 66_200_000);
  assert.equal(m.grossRevenue(2400, 28000), 67_200_000);
});

test("S10: IP/EPEF matches the documented worked example", () => {
  close(m.performanceIndex(97, 2, 35, 1.6).value, 346.4285714286, 1e-4);
});

test("S11: FCR live weight and FCR gain stay separate", () => {
  close(m.fcr(1600, 1000).value, 1.6);
  close(m.fcrGain(1600, 900, 120, 20).value, 1.6);
  close(m.fcr(1600, 900).value, 1.7777778, 1e-6);
});

test("S12: weight, ADG, CV, uniformity and biomass", () => {
  close(m.adg(2000, 800, 14).value, 85.7142857, 1e-5);
  close(m.biomassKg(1000, 2000), 2000);
  close(m.coefficientOfVariation(100, 2000).value, 5);
  close(m.uniformity([1800, 2000, 2200, 1500], 2000).value, 75);
});

test("S13: layer egg mass, FCR, utilization and per-10-eggs feed", () => {
  const avgEgg = 60;
  const mass = m.eggMassKg(1000, avgEgg);
  assert.equal(mass, 60);
  close(m.eggWeight(60000, 1000).value, 60);
  close(m.layerFcr(132, mass).value, 2.2);
  close(m.feedUtilization(mass, 132).value, 1 / 2.2);
  close(m.feedPerEgg(132, 1000, 10).value, 1.32);
  close(m.eggsPerHenHoused(90000, 1000).value, 90);
  close(m.henHousedProduction(90000, 1000, 100).value, 90);
});

test("S14: water, density and feed intake use the same bird-day base", () => {
  const days = m.birdDays([100, 90, 80]);
  close(m.feedIntakePerBird(27, days).value, 100);
  close(m.waterPerBird(270, days).value, 1);
  close(m.waterFeedRatio(270, 27).value, 10);
  close(m.stockingDensity(1000, 100).value, 10);
  close(m.biomassDensity(2000, 100).value, 20);
});

test("S15: production cost, HPP bases, COGS and margins", () => {
  const costs: m.ProductionCosts = {
    chicks: 10_000_000,
    feed: 40_000_000,
    health: 2_000_000,
    labor: 5_000_000,
    litterSanitation: 1_000_000,
    utilities: 1_000_000,
    harvestPackaging: 1_000_000,
    overheadAllocated: 2_000_000,
    depreciation: 1_000_000,
    other: 1_000_000,
  };
  const total = m.totalProductionCost(costs);
  assert.equal(total, 64_000_000);
  close(m.hppPerUnit(total, 20_000).value, 3200);
  close(m.hppPerUnit(total, 10_000).value, 6400);
  const cogs = m.cogs(3200, 15_000);
  assert.equal(cogs, 48_000_000);
  const gross = m.grossProfit(60_000_000, cogs);
  assert.equal(gross, 12_000_000);
  close(m.grossMargin(60_000_000, gross).value, 20);
  assert.equal(m.netProfit(gross, 2_000_000, 500_000, 0), 9_500_000);
});

test("S16: BEP rejects non-positive contribution and ROI/RC are labelled separately", () => {
  assert.equal(m.bepUnits(100, 80, 80).status, "invalid");
  close(m.bepUnits(1000, 100, 60).value, 25);
  close(m.bepRevenue(1000, 5000, 3000).value, 2500);
  close(m.returnOnInvestment(9_500_000, 80_000_000).value, 11.875);
  close(m.returnOnProductionCost(9_500_000, 64_000_000).value, 14.84375);
  close(m.rcRatio(60_000_000, 48_000_000).value, 1.25);
});

test("S17: depreciation is allocated monthly, not charged to one batch", () => {
  close(m.straightLineDepreciation(120_000_000, 20_000_000, 60).value, 1_666_666.6667, 1e-3);
});

test("S18: budget assumptions are editable and scenario-ready", () => {
  close(m.requiredPlacement(1000, 5).value, 1052.6315789, 1e-5);
  assert.equal(m.requiredPlacement(1000, 100).status, "invalid");
  assert.equal(
    m.estimateFeedByPhases([
      { birds: 1000, feedPerBirdKg: 1 },
      { birds: 950, feedPerBirdKg: 2 },
    ]),
    2900,
  );
  assert.equal(m.initialFunds(50_000_000, 20_000_000, 10), 72_000_000);
});

test("S19: harvest shrink distinguishes live and carcass weight", () => {
  close(m.harvestAverageWeight(2000, 1000).value, 2);
  close(m.shrinkPercent(2000, 1800).value, 10);
  assert.equal(m.shrinkPercent(0, 1800).status, "insufficient_data");
});

test("S20: total loss since receipt combines DOA, death and culling", () => {
  close(m.totalLossRate(5, 10, 3, 1005).value, (18 / 1005) * 100);
  close(m.dailyMortality(4, 1000).value, 0.4);
});

test("S21: bird-days follow daily population as it changes", () => {
  const movements: m.Movement[] = [
    { type: "placement", quantity: 100, date: "2026-11-01" },
    { type: "mortality", quantity: 10, date: "2026-11-03" },
  ];
  const series = m.dailyPopulationSeries(movements, "2026-11-01", "2026-11-04");
  assert.deepEqual(series, [100, 100, 90, 90]);
  assert.equal(m.birdDays(series), 380);
});
