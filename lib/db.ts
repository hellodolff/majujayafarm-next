import { Pool, type PoolClient } from "pg";

const globalForDb = globalThis as unknown as { majuPool?: Pool };

export function getPool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!globalForDb.majuPool) {
    globalForDb.majuPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
    });
  }
  return globalForDb.majuPool;
}

// Every tenant query runs inside a transaction with the RLS setting applied.
export async function withUser<T>(
  userId: string,
  fn: (client: PoolClient) => Promise<T>,
  reason?: string,
): Promise<T> {
  const pool = getPool();
  if (!pool) throw new Error("DATABASE_URL is not configured");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.user_id', $1, true)", [userId]);
    if (reason) {
      await client.query("SELECT set_config('app.reason', $1, true)", [reason]);
    }
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
