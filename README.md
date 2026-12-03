# MAJUJAYAFARM

Livestock farm management SaaS. Next.js 16 (App Router) + React 19 + Tailwind CSS v4 + **Neon Lakebase Postgres**, Indonesian/English switching.

The logic implemented here follows `Penyempurnaan_Logika_Sistem_dan_Rumus_Peternakan_Ayam.md`: batch-centric records, population from a mutation ledger, separate death/culling/harvest/sales, feed and product stock ledgers, audit trails, and explicit metric definitions with data-quality status.

## 1. Architecture overview

```
Browser
 └─ Next.js App Router
     ├─ proxy.ts                → cookie guard
     ├─ /login + /api/auth/*    → app-level auth (scrypt + httpOnly session)
     ├─ /api/data/[table]       → generic whitelisted tenant CRUD
     ├─ /api/metrics            → backend calculation engine results
     ├─ /dashboard, /finance    → charts + MetricsPanel (status-aware indicators)
     ├─ /planning               → BEP/ROI/R-C + 3-scenario simulation
     └─ /report                 → filtered reports + CSV
          └─ pg (pooled DATABASE_URL)
               └─ Neon Lakebase Postgres
                    ├─ RLS via set_config('app.user_id', ...) per transaction
                    ├─ population_movements → refresh_batch_population()
                    ├─ feed_records → goods_movements → stock_history
                    └─ audit_logs on critical tables
```

Key decisions:

- `lib/metrics.ts` is the single source of truth for every formula. UI never defines a formula.
- Every ratio returns `{value, status, note}`. Zero denominators, insufficient samples, and non-positive contribution return **"Belum cukup data"** / **"Tidak dapat dihitung"**, never a misleading `0`.
- `current_population` is derived from `population_movements` by a trigger; it is not a freely editable number. DOA is tracked against `birds_received` and never reduces live population.
- Feed usage creates exactly one stock outflow through `goods_movements`; the stock trigger then updates inventory once.
- Product sales reduce product stock and revenue only — never live population again.
- Benchmarks carry strain, age range, sex, housing, source, version, effective date and `kind` (`technical_reference` / `historical_reference` / `planning_assumption`); old numbers are not hardcoded defaults.
- Corrections use approved adjustments and reversals; `audit_logs` stores actor, time, before/after and reason.

## 2. Project structure

```
app/api/{auth,data,metrics,health}/...
app/(app)/{dashboard,finance,planning,report,...}/page.tsx
components/crud/resource-manager.tsx
components/metrics/metrics-panel.tsx
lib/
  metrics.ts                  pure, tested formulas
  finance.ts                  wrappers used by planning UI
  db.ts, server/auth.ts, auth-client.tsx, api.ts
  config/resources.ts         table/field/column definitions + tabs
  i18n/dictionaries.ts
db/migrations/0001_init.sql        base schema, auth, RLS, stock trigger
db/migrations/0002_poultry_logic.sql ledgers, benchmarks, audit, validation
db/migrations/0003_harvest_pricing.sql harvest price, net weight/amount
db/migrations/0004_harvest_integration.sql harvest -> population + sale
db/migrations/0005_harvest_sync.sql full insert/update/delete sync + opening ledger
db/seed.sql, db/seed-poultry.sql
tests/metrics.test.ts          21 unit tests for the documented scenarios
scripts/run-sql.mjs            run one SQL file
scripts/migrate.mjs            migration runner (safe on existing databases)
neon.ts, proxy.ts
```

## 3. Setup

```bash
cd C:\Users\Astropc\majujayafarm
npm i -g neon@latest
neon init -y --org-id org-silent-cloud-17943716 \
  --project-id twilight-sky-80004809 --branch production --services postgres
neon deploy                 # writes DATABASE_URL into .env.local
npm install
npm test                    # 21 formula tests
npm run db:migrate          # applies every pending migration, including existing databases
npm run db:sync             # re-apply only 0005 (harvest/population/finance sync)
npm run dev
```

Optional demo data: `npm run db:seed` then `npm run db:seed:poultry` (after first sign-up).

Checks: `npm run typecheck`, `npm test`, `npm run build`.

## 4. Formula coverage

| Area | Implemented indicators |
|---|---|
| Population | ledger population, placement, DOA, mortality, culling, depletion, livability, daily mortality, approved adjustments, transfers |
| Growth | sample average weight, ADG, CV, uniformity, estimated biomass |
| Broiler/male | FCR (live weight), FCR gain basis, performance index (IP/PEF), feed intake per bird-day |
| Layer | hen-days, HDP, HHP, eggs/hen housed, egg weight, egg mass, layer FCR, feed utilization, feed per N eggs, unmarketable egg rate |
| Environment | bird-days, water/bird/day, water:feed, stocking density (head and biomass) |
| Harvest/sales | live vs carcass weight, shrink %, gross and net revenue with returns as reversals |
| Finance | production cost breakdown, HPP per kg/bird/egg, COGS, gross/net profit, gross margin, BEP units/revenue, ROI, return on production cost, R/C, straight-line depreciation |
| Planning | DOC requirement from planned loss, phase-based feed estimate, working capital, initial funds, conservative/base/optimistic scenarios |

All formulas and versioned assumptions live in `lib/metrics.ts`; the backend route `/api/metrics` assembles them from source tables and returns source counts plus a generation timestamp.

## 5. Security & data quality

- RLS on every tenant table with `FORCE ROW LEVEL SECURITY`; API sets `app.user_id` inside a transaction via `withUser()`.
- Table and column names in the generic API are whitelisted from `lib/config/resources.ts`; all values are parameterized.
- Population mutations are validated against available birds before insert; unapproved adjustments are rejected.
- Egg quality categories are constrained to sum to `total_eggs`; feed `used_qty_kg` is a generated column, so issued/returned/leftover cannot drift.
- Passwords are scrypt-hashed; session tokens are random and stored only as SHA-256 hashes in httpOnly cookies.
- `DATABASE_URL` is server-only; use `DATABASE_URL_UNPOOLED` for migrations (scripts do this automatically).

## 6. Adding a module

1. Add the table + RLS policy under `db/migrations/`.
2. Add the row type to `lib/types/database.ts`.
3. Add a `resources` entry and optional tab in `lib/config/resources.ts`.
4. Add dictionary keys in both locales and, if it is a formula, a tested function in `lib/metrics.ts`.
