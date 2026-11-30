import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export async function GET() {
  const configured = Boolean(process.env.DATABASE_URL);
  let connected = false;
  if (configured) {
    try {
      await getPool()?.query("select 1");
      connected = true;
    } catch {
      connected = false;
    }
  }
  return NextResponse.json({ configured, connected });
}
