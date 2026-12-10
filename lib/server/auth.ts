import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { getPool } from "@/lib/db";
import { SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/constants";

const scrypt = promisify(scryptCallback);
export { SESSION_COOKIE };
const SESSION_DAYS = Math.floor(SESSION_MAX_AGE / 86400);

export interface AuthUser {
  id: string;
  username: string | null;
  role: "owner" | "viewer";
}

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  const [salt, key] = stored.split(":");
  if (!salt || !key) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(key, "hex");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

export async function createSession(userId: string): Promise<string> {
  const pool = getPool();
  if (!pool) throw new Error("DATABASE_URL is not configured");
  const token = randomBytes(32).toString("base64url");
  await pool.query(
    `insert into public.sessions (user_id, token_hash, expires_at)
     values ($1, $2, now() + ($3 || ' days')::interval)`,
    [userId, hashToken(token), String(SESSION_DAYS)],
  );
  return token;
}

export async function deleteSession(token: string): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  await pool.query("delete from public.sessions where token_hash = $1", [hashToken(token)]);
}

export async function currentUser(): Promise<AuthUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const pool = getPool();
  if (!pool) return null;
  const { rows } = await pool.query(
    `select u.id, coalesce(u.username, split_part(u.email, '@', 1)) as username, u.role
       from public.sessions s
       join public.users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > now()`,
    [hashToken(token)],
  );
  return (rows[0] as AuthUser) ?? null;
}

export async function requireUser(): Promise<AuthUser> {
  const user = await currentUser();
  if (!user) throw new Error("UNAUTHORIZED");
  return user;
}

export async function requireEditor(): Promise<AuthUser> {
  const user = await requireUser();
  if (user.role !== "owner") throw new Error("FORBIDDEN");
  return user;
}

// Viewers read the owner's data; owners read their own.
export async function dataUserId(user: AuthUser): Promise<string> {
  if (user.role === "owner") return user.id;
  const configured = process.env.OWNER_USER_ID;
  if (configured) return configured;
  const pool = getPool();
  if (!pool) throw new Error("DATABASE_URL is not configured");
  const { rows } = await pool.query(
    "select id from public.users where role = 'owner' order by created_at limit 1",
  );
  return rows[0]?.id ?? user.id;
}
