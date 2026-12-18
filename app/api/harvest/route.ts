import { NextResponse } from "next/server";
import { withUser } from "@/lib/db";
import { requireEditor } from "@/lib/server/auth";
import { errorMessage, num } from "@/lib/utils";

function bustOwnerCache(ownerId: string) {
  const g = globalThis as unknown as { __mjjDataCache?: Map<string, { at: number; data: unknown }> };
  const cache = g.__mjjDataCache;
  if (!cache) return;
  for (const k of cache.keys()) if (k.startsWith(`${ownerId}:`)) cache.delete(k);
}

export async function POST(request: Request) {
  try {
    const user = await requireEditor();
    const body = (await request.json()) as Record<string, unknown>;
    const batchId = String(body.batch_id ?? "");
    const date = String(body.date ?? "");
    const birds = num(body.birds);
    const gross = num(body.live_weight_kg);
    const basis = String(body.dasar_bobot ?? "live");
    const price = num(body.harga_per_kg);

    if (!batchId || !date || birds <= 0 || gross <= 0 || !price || !["live", "carcass"].includes(basis)) {
      return NextResponse.json({ error: "Lengkapi field wajib panen" }, { status: 400 });
    }

    const harvest = await withUser(
      user.id,
      async (client) => {
        const batch = await client.query(
          "select current_population from public.batches where id = $1 and user_id = $2",
          [batchId, user.id],
        );
        if (!batch.rows.length) throw new Error("Batch tidak ditemukan");
        if (birds > num(batch.rows[0].current_population)) {
          throw new Error("Jumlah melebihi populasi tersedia");
        }

        const paymentTerm = String(body.payment_term ?? "cash") === "tempo" ? "tempo" : "cash";
        const dueDate = body.due_date ? String(body.due_date) : null;
        const paidAmount = Math.max(0, num(body.paid_amount));
        const netAmount = Math.max(gross - num(body.potongan_bobot_kg), 0) * price;
        const paymentStatus = paymentTerm === "cash" || paidAmount >= netAmount ? "paid" : paidAmount > 0 ? "partial" : "unpaid";

        const result = await client.query(
          `insert into public.harvests (
             user_id, batch_id, date, birds, live_weight_kg, dasar_bobot,
             buyer_id, potongan_bobot_kg, harga_per_kg, biaya_angkut,
             harvest_cost, note, payment_term, due_date, paid_amount, payment_status
           ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning *`,
          [
            user.id, batchId, date, birds, gross, basis,
            body.buyer_id || null, num(body.potongan_bobot_kg), price,
            num(body.biaya_angkut), num(body.harvest_cost), body.note ?? null,
            paymentTerm, dueDate, paidAmount, paymentStatus,
          ],
        );

        // harvest_to_sale() reduces population once, records sales once, adds product stock once.
        return result.rows[0];
      },
      typeof body.reason === "string" ? body.reason : undefined,
    );

    bustOwnerCache(user.id);
    return NextResponse.json(harvest, { status: 201 });
  } catch (cause) {
    const message = errorMessage(cause);
    if (message === "FORBIDDEN") {
      return NextResponse.json({ error: "Read-only account" }, { status: 403 });
    }
    if (message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    }
    if (message.includes("melebihi populasi") || message.includes("wajib")) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
