import { NextResponse } from "next/server";

export const runtime = "nodejs";

export function GET() {
  return NextResponse.json({
    ok: true,
    mode: process.env.NEXT_PUBLIC_DATA_MODE === "firebase" ? "firebase" : "preview",
    time: new Date().toISOString(),
  });
}
