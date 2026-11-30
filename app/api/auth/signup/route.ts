import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { createSession, hashPassword, SESSION_COOKIE } from "@/lib/server/auth";
import { errorMessage } from "@/lib/utils";

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 7 * 24 * 60 * 60,
};

export async function POST(request: Request) {
  try {
    const { email, password } = (await request.json()) as {
      email?: string;
      password?: string;
    };
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }
    const normalized = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 },
      );
    }

    const pool = getPool();
    if (!pool) {
      return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
    }
    const existing = await pool.query("select 1 from public.users where email = $1", [normalized]);
    if (existing.rowCount) {
      return NextResponse.json({ error: "Email already registered" }, { status: 409 });
    }

    const hash = await hashPassword(password);
    const { rows } = await pool.query(
      "insert into public.users (email, password_hash) values ($1, $2) returning id, email",
      [normalized, hash],
    );
    const user = rows[0];
    const token = await createSession(user.id);
    const response = NextResponse.json(user, { status: 201 });
    response.cookies.set(SESSION_COOKIE, token, cookieOptions);
    return response;
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 });
  }
}
