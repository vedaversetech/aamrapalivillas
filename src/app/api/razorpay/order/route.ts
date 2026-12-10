import { NextResponse } from "next/server";
import { activeSession, sessionToken } from "@/lib/server/auth";
import { mysqlConfigured } from "@/lib/server/db";
import { checkPaymentPeriods, getUserById, getSettings, periodClash } from "@/lib/server/store";
import { createRazorpayOrder } from "@/lib/server/razorpay";
import { gatewayCredentials } from "@/lib/server/gateway";
import { billForPeriods } from "@/lib/billing";
import { paymentCode } from "@/lib/format";
import type { Period } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Creates a Razorpay order for the selected months. The amount is computed on
 * the server from the society settings + the villa's extra-vehicle count, so a
 * tampered browser cannot pay less than the real bill.
 */
export async function POST(request: Request) {
  if (!mysqlConfigured()) {
    return NextResponse.json({ ok: false, error: "Database not configured." }, { status: 503 });
  }
  const credentials = await gatewayCredentials();
  if (!credentials.keyId || !credentials.keySecret || !credentials.enabled) {
    return NextResponse.json(
      { ok: false, code: "not_configured", error: "Online payments are not enabled yet." },
      { status: 503 },
    );
  }

  const token = await sessionToken();
  const session = token ? await activeSession(token) : null;
  if (!session) return NextResponse.json({ ok: false, error: "Please sign in." }, { status: 401 });
  const user = await getUserById(session.user_id);
  if (!user || !user.active) return NextResponse.json({ ok: false, error: "Account not active." }, { status: 403 });

  let body: { periods?: Period[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Malformed request." }, { status: 400 });
  }

  const periods = (body.periods ?? []).filter(
    (p) => Number.isInteger(p?.year) && Number.isInteger(p?.month) && p.month >= 1 && p.month <= 12,
  );
  if (!periods.length) {
    return NextResponse.json({ ok: false, error: "Select at least one month." }, { status: 400 });
  }

  const settings = await getSettings();
  const periodProblem = checkPaymentPeriods(periods, settings.paymentYears ?? []);
  if (periodProblem) {
    return NextResponse.json({ ok: false, code: "invalid_periods", error: periodProblem }, { status: 400 });
  }

  const clash = await periodClash(user.villa, periods);
  if (clash) {
    return NextResponse.json(
      {
        ok: false,
        code: "duplicate_period",
        error: `${String(clash.month).padStart(2, "0")}/${clash.year} is already recorded. Refresh and try again.`,
      },
      { status: 409 },
    );
  }

  const bill = billForPeriods(settings, user.extraVehicles ?? 0, periods);
  const reference = paymentCode(user.villa, periods, settings.referencePrefix ?? "T");

  try {
    const order = await createRazorpayOrder({
      amount: bill.total * 100,
      receipt: `v${user.villa.replace(/[^a-zA-Z0-9]/g, "")}-${Date.now().toString(36)}`,
      notes: {
        villa: user.villa,
        periods: JSON.stringify(periods),
        kind: "maintenance",
        reference,
      },
    });

    return NextResponse.json({
      ok: true,
      data: {
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId: credentials.keyId,
        reference,
        bill,
        villa: user.villa,
        ownerName: user.ownerName,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("[razorpay:order]", error);
    const detail = error instanceof Error ? error.message : "";
    const authProblem = detail.includes("401") || detail.includes("Authentication failed");
    return NextResponse.json(
      {
        ok: false,
        error: authProblem
          ? "Online payment is not set up correctly. Please pay at the office or contact the society, and try again later."
          : "Could not start the payment just now. Please try again in a moment.",
      },
      { status: 502 },
    );
  }
}
