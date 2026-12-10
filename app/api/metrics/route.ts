import { NextResponse } from "next/server";
import { withUser } from "@/lib/db";
import { dataUserId, requireEditor } from "@/lib/server/auth";
import * as M from "@/lib/metrics";
import { errorMessage, num } from "@/lib/utils";

type Row = Record<string, unknown>;

const sumBy = (rows: Row[], key: string) =>
  rows.reduce((total, row) => total + num(row[key]), 0);

export async function GET(request: Request) {
  try {
    const user = await requireEditor();
    const ownerId = await dataUserId(user);
    const url = new URL(request.url);
    const batchId = url.searchParams.get("batchId") ?? undefined;
    const from = url.searchParams.get("from") ?? undefined;
    const to = url.searchParams.get("to") ?? undefined;

    const raw = await withUser(ownerId, async (client) => {
      const query = async (
        table: string,
        dateColumn = "date",
        idColumn = "batch_id",
      ) => {
        const values: unknown[] = [ownerId];
        let sql = `select * from public.${table} where user_id = $1`;
        if (batchId) {
          values.push(batchId);
          sql += ` and ${idColumn} = $${values.length}`;
        }
        if (from) {
          values.push(from);
          sql += ` and ${dateColumn} >= $${values.length}`;
        }
        if (to) {
          values.push(to);
          sql += ` and ${dateColumn} <= $${values.length}`;
        }
        const result = await client.query(sql, values);
        return result.rows as Row[];
      };

      // A PoolClient handles one query at a time; read the ledgers sequentially.
      const movements = await query("population_movements");
      const batches = await query("batches", "start_date", "id");
      const weights = await query("weight_records");
      const feeds = await query("feed_records");
      const eggs = await query("egg_productions");
      const harvests = await query("harvests");
      const sales = await query("sales");
      const harvestSales = await query("harvest_sales");
      const batchCosts = await query("batch_costs");
      const allocations = await query("cost_allocations");
      const expenses = await query("expenses");

      return { movements, batches, weights, feeds, eggs, harvests, sales, harvestSales, batchCosts, allocations, expenses };
    });

    const movements: M.Movement[] = raw.movements.map((row) => ({
      type: String(row.type) as M.MovementType,
      quantity: num(row.quantity),
      batch_id: String(row.batch_id ?? ""),
      approved: Boolean(row.approved),
      date: String(row.date ?? ""),
    }));

    const population = M.populationFromMovements(movements, batchId);
    const series = M.dailyPopulationSeries(movements, from, to);
    const birdDays = M.birdDays(series);
    const count = (type: M.MovementType) =>
      sumBy(raw.movements.filter((row) => row.type === type), "quantity");

    const deaths = count("mortality");
    const doa = count("doa");
    const culled = count("culling");
    const birdsReceived =
      sumBy(raw.batches, "birds_received") || doa + count("placement");
    const birdsPlaced =
      sumBy(raw.batches, "birds_placed") || count("placement");

    const sortedWeights = [...raw.weights].sort((a, b) =>
      String(b.date ?? "").localeCompare(String(a.date ?? "")),
    );
    const latestWeight = sortedWeights[0];
    const earliestWeight = sortedWeights[sortedWeights.length - 1];
    const sampleCount = num(latestWeight?.sample_count);
    const avgWeight = M.averageWeight(
      num(latestWeight?.total_sample_gram),
      sampleCount,
    );
    const weighingDays =
      latestWeight && earliestWeight
        ? Math.max(
            0,
            Math.round(
              (new Date(String(latestWeight.date)).getTime() -
                new Date(String(earliestWeight.date)).getTime()) /
                86400000,
            ),
          )
        : 0;
    const adg = M.adg(
      num(latestWeight?.avg_weight_g),
      num(earliestWeight?.avg_weight_g),
      weighingDays,
    );
    const cv = M.coefficientOfVariation(num(latestWeight?.sd_g), num(latestWeight?.avg_weight_g));

    const feedKg = sumBy(raw.feeds, "used_qty_kg");
    const feedCost = raw.feeds.reduce(
      (total, row) => total + num(row.used_qty_kg) * num(row.unit_price),
      0,
    );

    const totalEggs = sumBy(raw.eggs, "total_eggs");
    const goodEggs = sumBy(raw.eggs, "good_eggs");
    const eggGram = sumBy(raw.eggs, "total_weight_gram");
    const eggWeight = M.eggWeight(eggGram, totalEggs);
    const eggMass = M.eggMassKg(totalEggs, eggWeight.value ?? 0);
    const henDays = raw.eggs.length ? sumBy(raw.eggs, "live_population") : birdDays;

    const harvestBirds = sumBy(raw.harvests, "birds");
    // FCR uses live weight only; carcass weight must never enter that denominator.
    const liveWeightKg = sumBy(
      raw.harvests.filter((row) => row.dasar_bobot !== "carcass"),
      "live_weight_kg",
    );
    const netHarvestKg = sumBy(raw.harvests, "net_weight_kg");
    const revenue =
      sumBy(raw.sales, "net_amount") +
      raw.harvestSales.reduce((total, row) => total + num(row.quantity) * num(row.price_per_kg), 0);

    const healthCategories = ["medicine", "vaccine", "vitamin"];
    const costs: M.ProductionCosts = {
      chicks: 0,
      feed: feedCost,
      health: sumBy(
        raw.expenses.filter((row) => healthCategories.includes(String(row.category))),
        "amount",
      ),
      labor: sumBy(raw.expenses.filter((row) => row.category === "labor"), "amount"),
      litterSanitation: 0,
      utilities: sumBy(raw.expenses.filter((row) => row.category === "other"), "amount"),
      harvestPackaging: sumBy(raw.harvests, "harvest_cost") + sumBy(raw.harvests, "biaya_angkut"),
      overheadAllocated: sumBy(raw.allocations, "amount"),
      depreciation: 0,
      other: sumBy(raw.batchCosts, "amount"),
    };
    const totalCost = M.totalProductionCost(costs);

    const biomassKg = avgWeight.value === null ? 0 : M.biomassKg(population, avgWeight.value);
    const producedKg = liveWeightKg + biomassKg;
    const fcrValue = M.fcr(feedKg, producedKg);
    const livability = M.livability(deaths, culled, birdsPlaced);
    const selectedBatch = batchId ? raw.batches[0] : undefined;
    const start = batchId
      ? selectedBatch?.start_date
      : raw.batches.slice().sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)))[0]?.start_date;
    const endDate =
      selectedBatch?.status === "harvested" && selectedBatch?.end_date
        ? String(selectedBatch.end_date)
        : to ?? new Date().toISOString().slice(0, 10);
    const ageDays =
      start && String(start).length > 0
        ? Math.max(
            0,
            Math.round(
              (new Date(endDate).getTime() - new Date(String(start)).getTime()) / 86400000,
            ),
          )
        : 0;

    const harvestSalesKg = sumBy(raw.harvestSales, "quantity");
    const outputKg = netHarvestKg + harvestSalesKg || liveWeightKg || eggMass;
    const hppKg = M.hppPerUnit(totalCost, outputKg);
    const hppBird = M.hppPerUnit(totalCost, harvestBirds);
    const hppEgg = M.hppPerUnit(totalCost, goodEggs);
    const cogs = M.cogs(hppKg.value ?? 0, outputKg);
    const gross = M.grossProfit(revenue, cogs);

    return NextResponse.json({
      batchId: batchId ?? "all",
      period: { from: from ?? null, to: to ?? null },
      population: {
        value: population,
        status: "ok",
        note: "Derived from population_movements",
      },
      metrics: {
        population: { value: population, status: "ok" },
        mortality: M.mortalityRate(deaths, birdsPlaced),
        doa: M.doaRate(doa, birdsReceived),
        culling: M.cullingRate(culled, birdsPlaced),
        depletion: M.depletionRate(deaths, culled, birdsPlaced),
        livability,
        dailyMortality: M.dailyMortality(deaths, Math.max(1, series[0] ?? 0)),
        fcr: fcrValue,
        fcrGain: M.fcrGain(feedKg, liveWeightKg, biomassKg, 0),
        ip: M.performanceIndex(
          livability.value ?? 0,
          (avgWeight.value ?? 0) / 1000,
          ageDays,
          fcrValue.value ?? 0,
        ),
        feedIntake: M.feedIntakePerBird(feedKg, birdDays),
        birdDays: { value: birdDays, status: birdDays > 0 ? "ok" : "insufficient_data" },
        avgWeight,
        adg,
        cv,
        uniformity: {
          value: null,
          status: "insufficient_data",
          note: "Perlu bobot individu per sampel",
        },
        eggMass: { value: eggMass, status: totalEggs > 0 ? "ok" : "insufficient_data" },
        hdp: M.henDayProduction(totalEggs, henDays),
        hhp: M.henHousedProduction(totalEggs, birdsPlaced, Math.max(1, ageDays)),
        eggWeight,
        layerFcr: M.layerFcr(feedKg, eggMass),
        badEggs: M.badEggRate(totalEggs - goodEggs, totalEggs),
        hppKg,
        hppBird,
        hppEgg,
        cogs: { value: cogs, status: outputKg > 0 ? "ok" : "insufficient_data" },
        grossProfit: { value: gross, status: revenue > 0 ? "ok" : "insufficient_data" },
        netProfit: { value: gross, status: revenue > 0 ? "ok" : "insufficient_data" },
        margin: M.grossMargin(revenue, gross),
        roi: M.returnOnInvestment(gross, totalCost),
        rc: M.rcRatio(revenue, totalCost),
      },
      costs: { ...costs, total: totalCost },
      sources: {
        movements: raw.movements.length,
        batches: raw.batches.length,
        weights: raw.weights.length,
        feeds: raw.feeds.length,
        eggs: raw.eggs.length,
        harvests: raw.harvests.length,
        sales: raw.sales.length,
      },
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = errorMessage(error);
    if (message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    }
    if (message === "FORBIDDEN") {
      return NextResponse.json({ error: "Read-only account" }, { status: 403 });
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
