import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import {
  createSession,
  SESSION_COOKIE,
  verifyPassword,
} from "@/lib/server/auth";
import { errorMessage } from "@/lib/utils";

export async function POST(request: Request) {
  try {
    const { email, password } = (await request.json()) as {
      email?: string;
      password?: string;
    };
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }

    const pool = getPool();
    if (!pool) {
      return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
    }
    const { rows } = await pool.query(
      "select id, email, password_hash from public.users where email = $1",
      [email.trim().toLowerCase()],
    );
    const record = rows[0];
    if (!record || !(await verifyPassword(password, record.password_hash))) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const token = await createSession(record.id);
    const response = NextResponse.json({ id: record.id, email: record.email });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return response;
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 });
  }
}
