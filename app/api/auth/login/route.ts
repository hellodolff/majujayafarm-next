import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import {
  createSession,
  SESSION_COOKIE,
  verifyPassword,
} from "@/lib/server/auth";

export async function POST(request: Request) {
  try {
    const { username, password, email } = (await request.json()) as {
      username?: string;
      password?: string;
      email?: string;
    };
    const identifier = (username ?? email ?? "").trim().toLowerCase();
    if (!identifier || !password) {
      return NextResponse.json({ error: "Username and password are required" }, { status: 400 });
    }
    if (password.length > 128) {
      return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
    }

    const pool = getPool();
    if (!pool) {
      return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
    }
    const { rows } = await pool.query(
      `select id, username, role, password_hash from public.users
        where lower(username) = $1 or lower(email) = $1`,
      [identifier],
    );
    const record = rows[0];
    if (!record || !(await verifyPassword(password, record.password_hash))) {
      return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
    }

    const token = await createSession(record.id);
    const response = NextResponse.json({
      id: record.id,
      username: record.username,
      role: record.role,
    });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return response;
  } catch (error) {
    console.error("Login failed", error);
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
