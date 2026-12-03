import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

// Load .env.local / .env the same way scripts/run-sql.mjs does.
for (const envFile of [".env.local", ".env"]) {
  if (!existsSync(envFile)) continue;
  const content = await readFile(envFile, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].replace(/^(["'])|(["'])$/g, "");
    }
  }
}

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set. Run `neon deploy` or `neon env pull` first.");
  process.exit(1);
}

const dir = path.join("db", "migrations");
const files = (await readdir(dir)).filter((file) => file.endsWith(".sql")).sort();

const client = new pg.Client({ connectionString });

async function has(sql) {
  const result = await client.query(sql);
  return Boolean(result.rows[0]?.ok);
}

try {
  await client.connect();
  await client.query(
    `create table if not exists public.schema_migrations (
       version text primary key,
       applied_at timestamptz not null default now()
     )`,
  );

  const applied = new Set(
    (await client.query("select version from public.schema_migrations")).rows.map(
      (row) => row.version,
    ),
  );

  // Existing databases were created before migration tracking existed.
  // Detect how far they already are and never re-run that baseline.
  if (applied.size === 0 && (await has("select to_regclass('public.users') is not null as ok"))) {
    let baseline = files[0];
    if (await has("select to_regclass('public.population_movements') is not null as ok")) {
      baseline = "0002_poultry_logic.sql";
    }
    if (
      await has(
        `select exists (
           select 1 from information_schema.columns
           where table_schema = 'public' and table_name = 'harvests' and column_name = 'net_amount'
         ) as ok`,
      )
    ) {
      baseline = "0003_harvest_pricing.sql";
    }
    if (
      await has(
        `select coalesce(
           pg_get_functiondef(to_regprocedure('public.harvest_to_sale()')),
           ''
         ) like '%population_movements%' as ok`,
      )
    ) {
      baseline = "0004_harvest_integration.sql";
    }

    for (const file of files) {
      await client.query(
        "insert into public.schema_migrations (version) values ($1) on conflict do nothing",
        [file],
      );
      applied.add(file);
      if (file === baseline) break;
    }
    console.log(`Existing database detected. Baseline: ${baseline}`);
  }

  for (const file of files) {
    if (applied.has(file)) {
      console.log(`skip    ${file}`);
      continue;
    }

    const sql = await readFile(path.join(dir, file), "utf8");
    try {
      await client.query("begin");
      await client.query(sql);
      await client.query("insert into public.schema_migrations (version) values ($1)", [file]);
      await client.query("commit");
      console.log(`applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      console.error(`Failed to apply ${file}: ${error.message}`);
      process.exitCode = 1;
      break;
    }
  }
} finally {
  await client.end();
}
