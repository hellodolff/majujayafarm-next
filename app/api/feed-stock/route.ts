import { NextResponse } from "next/server";
import { withUser } from "@/lib/db";
import { dataUserId, requireUser } from "@/lib/server/auth";
import { stockState } from "@/lib/feed";
import { errorMessage, num } from "@/lib/utils";

type Row = Record<string, unknown>;

export async function GET() {
  try {
    const user = await requireUser();
    const ownerId = await dataUserId(user);

    const rows = await withUser(ownerId, async (client) => {
      const result = await client.query(
        `select
           i.id,
           i.name,
           i.unit,
           i.quantity,
           i.min_quantity,
           i.unit_cost,
           coalesce(u.avg_daily, 0) as avg_daily_usage,
           coalesce(u.sample_days, 0) as sample_days,
           lp.date as last_purchase_date,
           lp.unit_price as last_unit_price
         from public.inventory_items i
         left join (
           select item_id,
                  sum(used_qty_kg) /
                    greatest(least(30, current_date - min(date) + 1), 1) as avg_daily,
                  count(distinct date) as sample_days
             from public.feed_records
            where item_id is not null
              and used_qty_kg > 0
              and date >= current_date - interval '30 days'
            group by item_id
         ) u on u.item_id = i.id
         left join lateral (
           select p.date, p.unit_price
             from public.feed_purchases p
            where p.item_id = i.id
            order by p.date desc, p.created_at desc
            limit 1
         ) lp on true
         where i.user_id = $1
           and i.category = 'feed'
         order by i.name asc`,
        [ownerId],
      );
      return result.rows as Row[];
    });

    const items = rows.map((row) => ({
      id: String(row.id),
      name: String(row.name ?? ""),
      unit: String(row.unit ?? "kg"),
      quantity: num(row.quantity),
      min_quantity: num(row.min_quantity),
      unit_cost: num(row.unit_cost),
      avg_daily_usage: num(row.avg_daily_usage),
      sample_days: num(row.sample_days),
      last_purchase_date: row.last_purchase_date
        ? String(row.last_purchase_date).slice(0, 10)
        : null,
      last_unit_price:
        row.last_unit_price == null ? null : num(row.last_unit_price),
    }));

    const totals = items.reduce(
      (acc, item) => {
        const state = stockState(item.quantity, item.min_quantity);
        acc.total_quantity += item.quantity;
        acc.total_value += item.quantity * item.unit_cost;
        if (state === "low") acc.low_count += 1;
        if (state === "empty") acc.empty_count += 1;
        return acc;
      },
      { total_quantity: 0, total_value: 0, low_count: 0, empty_count: 0 },
    );

    return NextResponse.json({ items, totals });
  } catch (error) {
    const message = errorMessage(error);
    if (message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
