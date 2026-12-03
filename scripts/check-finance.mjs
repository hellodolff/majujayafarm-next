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

const triggers = await client.query(
  `select tgname, pg_get_triggerdef(oid) def
     from pg_trigger
    where tgrelid = 'public.expenses'::regclass and not tgisinternal
    order by tgname`,
);
console.log("EXPENSE TRIGGERS");
for (const row of triggers.rows) console.log(row.tgname, "=>", row.def);

const fn = await client.query(
  `select pg_get_functiondef('public.sync_source_ledger()'::regprocedure) as def`,
);
console.log("\nSYNC_SOURCE_LEDGER\n", fn.rows[0]?.def);

const recentExpenses = await client.query(
  `select id,user_id,date,category,amount,wallet_id,source_table,source_id,description
     from public.expenses order by created_at desc limit 10`,
);
console.log("\nRECENT EXPENSES", recentExpenses.rows);

const recentLedger = await client.query(
  `select id,date,direction,amount,wallet_id,source_table,source_id,category,description
     from public.financial_transactions order by created_at desc limit 15`,
);
console.log("\nRECENT LEDGER", recentLedger.rows);

const missing = await client.query(
  `select e.id,e.date,e.amount,e.wallet_id,e.source_table
     from public.expenses e
     left join public.financial_transactions ft
       on ft.source_table='expenses' and ft.source_id=e.id and ft.category='expense'
    where coalesce(e.amount,0) <> 0
      and coalesce(e.source_table,'') <> 'feed_purchases'
      and ft.id is null
    limit 20`,
);
console.log("\nEXPENSES MISSING LEDGER", missing.rows);

await client.end();
