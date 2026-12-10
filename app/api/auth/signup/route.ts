import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { createSession, hashPassword, SESSION_COOKIE } from "@/lib/server/auth";
import { normalizeUsername, USERNAME_PATTERN } from "@/lib/username";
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
    const { username, password } = (await request.json()) as {
      username?: string;
      password?: string;
    };
    const normalized = normalizeUsername(username);
    if (!normalized || !password) {
      return NextResponse.json({ error: "Username and password are required" }, { status: 400 });
    }
    if (!USERNAME_PATTERN.test(normalized)) {
      return NextResponse.json(
        { error: "Username must be 3-32 characters: letters, numbers, dot, dash, underscore" },
        { status: 400 },
      );
    }
    if (password.length < 8 || password.length > 128) {
      return NextResponse.json(
        { error: "Password must be 8-128 characters" },
        { status: 400 },
      );
    }

    const pool = getPool();
    if (!pool) {
      return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
    }
    const existing = await pool.query(
      "select 1 from public.users where lower(username) = $1",
      [normalized],
    );
    if (existing.rowCount) {
      return NextResponse.json({ error: "Username already taken" }, { status: 409 });
    }

    const hash = await hashPassword(password);
    const { rows } = await pool.query(
      `insert into public.users (username, password_hash, role)
       values ($1, $2, 'viewer')
       returning id, username, role`,
      [normalized, hash],
    );
    const user = rows[0];
    const token = await createSession(user.id);
    const response = NextResponse.json(user, { status: 201 });
    response.cookies.set(SESSION_COOKIE, token, cookieOptions);
    return response;
  } catch (error) {
    if (errorMessage(error).includes("users_username_key")) {
      return NextResponse.json({ error: "Username already taken" }, { status: 409 });
    }
    console.error("Signup failed", error);
    return NextResponse.json({ error: "Could not create account" }, { status: 500 });
  }
}
