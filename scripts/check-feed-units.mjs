import { readFile } from "node:fs/promises";
import pg from "pg";

for (const envFile of [".env.local", ".env"]) {
  try {
    const content = await readFile(envFile, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = match[2].replace(/^(['"])|(['"])$/g, "");
      }
    }
  } catch {}
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
});
await client.connect();
const items = await client.query(
  "select id,name,unit,quantity,min_quantity,category,unit_cost from public.inventory_items where category='feed' order by name limit 20",
);
console.log("items", items.rows);
const purchases = await client.query(
  "select id,item_id,quantity,unit,unit_price,total,date from public.feed_purchases order by created_at desc limit 10",
);
console.log("purchases", purchases.rows);
await client.end();
