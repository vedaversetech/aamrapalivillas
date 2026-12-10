import { NextResponse } from "next/server";
import { gatewayCredentials } from "@/lib/server/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tells the browser whether the checkout should be shown. Never exposes secrets. */
export async function GET() {
  const credentials = await gatewayCredentials();
  const enabled = Boolean(credentials.keyId && credentials.keySecret && credentials.enabled);
  return NextResponse.json(
    {
      enabled,
      provider: "razorpay",
      // Test keys start with rzp_test_ — the UI labels the checkout accordingly.
      testMode: enabled && credentials.testMode,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
