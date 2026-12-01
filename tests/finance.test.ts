import assert from "node:assert/strict";
import test from "node:test";
import { calculateLayer, calculateMeat, projectionByCommodity } from "../lib/finance";

test("broiler planning uses meat harvest formula", () => {
  const r = calculateMeat({
    commodity: "broiler",
    population: 5000,
    feedPerHeadKg: 0.12,
    feedPrice: 9500,
    cycleDays: 35,
    averageWeightKg: 2.1,
    salePricePerKg: 28000,
    otherCost: 3_000_000,
    mortalityRate: 3,
    cullingRate: 1,
  });
  assert.equal(r.commodity, "broiler");
  assert.ok(Math.abs(r.survivors - 4800) < 1e-6);
  assert.ok(Math.abs(r.feedKg - 21000) < 1e-6);
  assert.ok(Math.abs(r.harvestedKg - 10080) < 1e-6);
  assert.ok(Math.abs(r.revenue - 282240000) < 1e-3);
  assert.ok(r.fcr !== null && Math.abs(r.fcr - 21000 / 10080) < 1e-6);
});

test("jantan planning uses meat harvest formula with jantan inputs", () => {
  const r = calculateMeat({
    commodity: "jantan",
    population: 3000,
    feedPerHeadKg: 0.11,
    feedPrice: 9500,
    cycleDays: 60,
    averageWeightKg: 1.4,
    salePricePerKg: 32000,
    otherCost: 2_500_000,
    mortalityRate: 4,
    cullingRate: 1.5,
  });
  assert.equal(r.commodity, "jantan");
  assert.ok(Math.abs(r.survivors - 2835) < 1e-6);
  assert.ok(Math.abs(r.harvestedKg - 3969) < 1e-6);
  assert.ok(Math.abs(r.revenue - 127008000) < 1e-3);
  assert.ok(r.hppPerKg > 0);
});

test("layer planning uses hen-day/egg mass formula, not harvest weight", () => {
  const r = calculateLayer({
    commodity: "layer",
    population: 2000,
    feedPerHeadKg: 0.115,
    feedPrice: 9500,
    cycleDays: 30,
    hdpPercent: 88,
    eggWeightG: 62,
    salePricePerKgEgg: 28000,
    otherCost: 3_500_000,
    mortalityRate: 0.8,
    cullingRate: 0.4,
    badEggRate: 2,
  });
  assert.equal(r.commodity, "layer");
  // avg population = (2000 + 1976) / 2 = 1988; henDays = 1988*30
  assert.ok(Math.abs(r.henDays - 59640) < 1e-6);
  assert.ok(Math.abs(r.totalEggs - 52483.2) < 1e-4);
  assert.ok(Math.abs(r.saleableEggs - 51433.536) < 1e-4);
  assert.ok(Math.abs(r.eggMassKg - 3188.879232) < 1e-4);
  assert.ok(r.layerFcr !== null && r.layerFcr > 0);
  assert.ok(r.hppPerEgg > 0);
});

test("projection by commodity returns egg mass for layer and kg for meat", () => {
  const meat = projectionByCommodity({
    commodity: "broiler",
    population: 1000,
    feedPerHeadKg: 0.1,
    feedPrice: 9000,
    cycleDays: 30,
    averageWeightKg: 2,
    salePricePerKg: 25000,
    otherCost: 0,
    mortalityRate: 5,
    cullingRate: 0,
  });
  assert.equal(meat.commodity, "broiler");
  assert.ok(Math.abs(meat.output - 1900) < 1e-6);

  const layer = projectionByCommodity({
    commodity: "layer",
    population: 1000,
    feedPerHeadKg: 0.11,
    feedPrice: 9000,
    cycleDays: 30,
    hdpPercent: 90,
    eggWeightG: 60,
    salePricePerKgEgg: 26000,
    otherCost: 0,
    mortalityRate: 0,
    cullingRate: 0,
    badEggRate: 0,
  });
  assert.equal(layer.commodity, "layer");
  assert.ok(Math.abs(layer.totalEggs - 27000) < 1e-6);
  assert.ok(Math.abs(layer.output - 1620) < 1e-6);
});
