import { NextResponse } from "next/server";
import { resources, type Resource } from "@/lib/config/resources";
import { withUser } from "@/lib/db";
import { dataUserId, requireEditor, requireUser } from "@/lib/server/auth";
import { errorMessage } from "@/lib/utils";

type Context = { params: Promise<{ table: string }> };

type CacheEntry = { at: number; data: unknown };
const g = globalThis as unknown as { __mjjDataCache?: Map<string, CacheEntry> };
const dataCache = g.__mjjDataCache ?? (g.__mjjDataCache = new Map<string, CacheEntry>());
const TTL_MS = 30_000;

function cacheKey(ownerId: string, table: string, url: string) {
  const u = new URL(url);
  return `${ownerId}:${table}:${u.searchParams.toString()}`;
}
function bustTable(ownerId: string, _table: string) {
  // Mutations can affect derived tables (stock, ledger, metrics); clear owner cache.
  const prefix = `${ownerId}:`;
  for (const k of dataCache.keys()) if (k.startsWith(prefix)) dataCache.delete(k);
}

function resourceFor(table: string): Resource {
  const config = Object.values(resources).find((item) => item.table === table);
  if (!config) throw new Error(`Unknown table: ${table}`);
  return config;
}

function fail(error: unknown) {
  const message = errorMessage(error);
  if (message === "UNAUTHORIZED") {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  if (message === "FORBIDDEN") {
    return NextResponse.json({ error: "Read-only account" }, { status: 403 });
  }
  if (message.startsWith("Unknown table")) {
    return NextResponse.json({ error: message }, { status: 404 });
  }
  const validationHints = [
    "melebihi populasi",
    "Penyesuaian populasi",
    "Populasi tidak boleh negatif",
    "Jumlah mutasi harus",
    "egg_categories_exclusive",
    "Pembayaran",
    "pembayaran",
    "Pembelian pakan",
    "pembelian pakan",
  ];
  if (validationHints.some((hint) => message.includes(hint))) {
    return NextResponse.json({ error: message }, { status: 400 });
  }
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function GET(request: Request, context: Context) {
  try {
    const user = await requireUser();
    const ownerId = await dataUserId(user);
    const { table } = await context.params;
    const config = resourceFor(table);
    const url = new URL(request.url);
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const requested = url.searchParams.get("dateField") ?? "date";
    const dateField =
      config.columns.find(
        (column) => column.key === requested && column.format === "date",
      )?.key ?? null;

    const key = cacheKey(ownerId, table, request.url);
    const hit = dataCache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) {
      return NextResponse.json(hit.data, { headers: { "x-cache": "HIT", "Cache-Control": "private, max-age=15" } });
    }

    const fieldsParam = url.searchParams.get("fields");
    const safeFields = fieldsParam
      ? fieldsParam.split(",").map((s) => s.trim()).filter((s) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(s))
      : null;
    const selectCols = safeFields?.length ? [...new Set(["id", ...safeFields])].join(", ") : "*";

    const rows = await withUser(ownerId, async (client) => {
      const values: unknown[] = [ownerId];
      let sql = `select ${selectCols} from public.${table} where user_id = $1`;
      if (from && dateField) {
        values.push(from);
        sql += ` and ${dateField} >= $${values.length}`;
      }
      if (to && dateField) {
        values.push(to);
        sql += ` and ${dateField} <= $${values.length}`;
      }
      sql += ` order by ${config.sort ?? "created_at"} ${config.sort ? "asc" : "desc"}`;
      const result = await client.query(sql, values);
      return result.rows;
    });

    dataCache.set(key, { at: Date.now(), data: rows });
    return NextResponse.json(rows, { headers: { "x-cache": "MISS", "Cache-Control": "private, max-age=15" } });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const user = await requireEditor();
    const { table } = await context.params;
    const config = resourceFor(table);
    const body = (await request.json()) as Record<string, unknown>;
    const reason = typeof body.reason === "string" ? body.reason : undefined;
    const allowed = new Set(config.fields.map((field) => field.key));
    const entries = Object.entries(body).filter(([key]) => allowed.has(key));
    if (!entries.length) {
      return NextResponse.json({ error: "No valid fields provided" }, { status: 400 });
    }

    const columns = entries.map(([key]) => key).join(", ");
    const placeholders = entries.map((_, index) => `$${index + 2}`).join(", ");
    const values = entries.map(([, value]) => value);
    const rows = await withUser(user.id, async (client) => {
      const result = await client.query(
        `insert into public.${table} (user_id, ${columns}) values ($1, ${placeholders}) returning *`,
        [user.id, ...values],
      );
      return result.rows;
    }, reason);
    bustTable(user.id, table);
    return NextResponse.json(rows[0], { status: 201 });
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireEditor();
    const { table } = await context.params;
    const config = resourceFor(table);
    const body = (await request.json()) as Record<string, unknown>;
    const reason = typeof body.reason === "string" ? body.reason : undefined;
    const id = body.id;
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const allowed = new Set(config.fields.map((field) => field.key));
    const entries = Object.entries(body).filter(
      ([key, value]) => allowed.has(key) && key !== "id" && value !== undefined,
    );
    if (!entries.length) {
      return NextResponse.json({ error: "No valid fields provided" }, { status: 400 });
    }

    const protectedTables = new Set(["expenses", "financial_transactions"]);
    const sets = entries.map(([key], index) => `${key} = $${index + 1}`).join(", ");
    const values = [...entries.map(([, value]) => value), id, user.id];
    const rows = await withUser(user.id, async (client) => {
      const guard = protectedTables.has(table) ? " and source_table is null" : "";
      const result = await client.query(
        `update public.${table} set ${sets} where id = $${entries.length + 1} and user_id = $${entries.length + 2}${guard} returning *`,
        values,
      );
      return result.rows;
    }, reason);
    if (!rows.length) {
      if (protectedTables.has(table)) {
        const existing = await withUser(user.id, async (client) =>
          client.query(
            `select source_table from public.${table} where id = $1 and user_id = $2`,
            [id, user.id],
          ),
        );
        if (existing.rows[0]?.source_table) {
          return NextResponse.json(
            { error: "System-generated rows cannot be edited" },
            { status: 400 },
          );
        }
      }
      return NextResponse.json({ error: "Record not found" }, { status: 404 });
    }
    bustTable(user.id, table);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    const user = await requireEditor();
    const { table } = await context.params;
    resourceFor(table);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const reason = typeof body.reason === "string" ? body.reason : undefined;
    const id = body.id ?? new URL(request.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const protectedTables = new Set(["expenses", "financial_transactions"]);
    const rowCount = await withUser(user.id, async (client) => {
      const guard = protectedTables.has(table) ? " and source_table is null" : "";
      const result = await client.query(
        `delete from public.${table} where id = $1 and user_id = $2${guard}`,
        [id, user.id],
      );
      return result.rowCount;
    }, reason);
    if (!rowCount) {
      if (protectedTables.has(table)) {
        const existing = await withUser(user.id, async (client) =>
          client.query(
            `select source_table from public.${table} where id = $1 and user_id = $2`,
            [id, user.id],
          ),
        );
        if (existing.rows[0]?.source_table) {
          return NextResponse.json(
            { error: "System-generated rows cannot be deleted" },
            { status: 400 },
          );
        }
      }
      return NextResponse.json({ error: "Record not found" }, { status: 404 });
    }
    bustTable(user.id, table);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
