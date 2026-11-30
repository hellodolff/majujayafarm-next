import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import pg from "pg";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/run-sql.mjs <file.sql>");
  process.exit(1);
}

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

const sql = await readFile(file, "utf8");
const client = new pg.Client({ connectionString });

try {
  await client.connect();
  await client.query(sql);
  console.log(`Applied ${file}`);
} catch (error) {
  console.error(`Failed to apply ${file}: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
