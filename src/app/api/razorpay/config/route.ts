import { NextResponse } from "next/server";
import { razorpayConfigured, razorpayKeyId } from "@/lib/server/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tells the browser whether to show the Razorpay button. Never exposes secrets. */
export async function GET() {
  const enabled = razorpayConfigured();
  return NextResponse.json(
    {
      enabled,
      provider: "razorpay",
      // Test keys start with rzp_test_ — the UI labels the checkout accordingly.
      testMode: enabled && razorpayKeyId().startsWith("rzp_test_"),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
