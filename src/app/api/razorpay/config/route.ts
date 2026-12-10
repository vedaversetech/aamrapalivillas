import { NextResponse } from "next/server";
import { razorpayConfigured } from "@/lib/server/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tells the browser whether to show the Razorpay button. Never exposes keys. */
export async function GET() {
  return NextResponse.json({ enabled: razorpayConfigured() }, { headers: { "cache-control": "no-store" } });
}
