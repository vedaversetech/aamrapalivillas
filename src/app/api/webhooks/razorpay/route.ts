import { NextResponse } from "next/server";
import { bumpRevision, mysqlConfigured } from "@/lib/server/db";
import { findPaymentByGatewayId, insertPayment, listUsers, logAuditRecord } from "@/lib/server/store";
import { verifyWebhookSignature } from "@/lib/server/razorpay";
import { gatewayCredentials } from "@/lib/server/gateway";
import type { Period } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Safety net behind the browser callback: if a payer closes the tab after
 * Razorpay captures the money, this webhook still records the payment.
 *
 * Razorpay dashboard → Settings → Webhooks:
 *   URL:    https://aamrapalivillas.org.in/api/webhooks/razorpay
 *   Events: payment.captured
 *   Secret: the webhook secret set in Admin → Payment gateway
 */
export async function POST(request: Request) {
  if (!mysqlConfigured()) {
    return NextResponse.json({ ok: false, error: "Database not configured." }, { status: 503 });
  }
  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature");
  const { webhookSecret } = await gatewayCredentials();
  if (!verifyWebhookSignature(raw, signature, webhookSecret)) {
    return NextResponse.json({ ok: false, error: "Invalid signature." }, { status: 401 });
  }

  let event: {
    event?: string;
    payload?: { payment?: { entity?: { id: string; order_id: string; amount: number; notes?: Record<string, string> } } };
  };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false, error: "Malformed body." }, { status: 400 });
  }

  if (event.event !== "payment.captured") {
    return NextResponse.json({ ok: true, ignored: event.event ?? "unknown" });
  }

  const entity = event.payload?.payment?.entity;
  if (!entity?.id) return NextResponse.json({ ok: false, error: "No payment entity." }, { status: 400 });

  if (await findPaymentByGatewayId(entity.id)) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const notes = entity.notes ?? {};
  const villa = String(notes.villa ?? "");
  let periods: Period[] = [];
  try {
    periods = JSON.parse(String(notes.periods ?? "[]"));
  } catch {
    periods = [];
  }
  if (!villa) {
    return NextResponse.json({ ok: false, error: "Missing villa in payment notes." }, { status: 400 });
  }

  const owner = (await listUsers()).find((user) => user.villa === villa);
  const amount = entity.amount / 100;

  const payment = await insertPayment({
    villa,
    ownerName: owner?.ownerName ?? "",
    email: owner?.email ?? "",
    kind: notes.kind === "drive" ? "drive" : "maintenance",
    driveId: notes.driveId,
    periods,
    amount,
    paidOn: new Date().toISOString().slice(0, 10),
    mode: "UPI",
    tid: entity.id,
    status: "verified",
    source: "gateway",
    note: "Auto-verified by Razorpay webhook",
    reviewedBy: "Razorpay",
    gatewayOrderId: entity.order_id,
    gatewayPaymentId: entity.id,
  });

  await logAuditRecord({
    actorId: "razorpay",
    actorName: "Razorpay webhook",
    action: "payment.paid_online",
    target: `${villa} · ${entity.id}`,
    meta: `₹${amount}`,
  });
  await bumpRevision();

  return NextResponse.json({ ok: true, id: payment.id });
}
