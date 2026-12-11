import { NextResponse } from "next/server";
import { activeSession, sessionToken } from "@/lib/server/auth";
import { bumpRevision, mysqlConfigured } from "@/lib/server/db";
import { getUserById, getSettings, insertPayment, logAuditRecord, periodClash, tidExists } from "@/lib/server/store";
import { fetchRazorpayPayment, verifyCheckoutSignature } from "@/lib/server/razorpay";
import { gatewayCredentials } from "@/lib/server/gateway";
import { paymentCode } from "@/lib/format";
import { receiptSignature } from "@/lib/server/receipt-code";
import { paymentReceiptEmail, sendMail } from "@/lib/email";
import type { Period } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Called by the browser right after Razorpay Checkout succeeds. We verify the
 * signature (and re-check the captured amount with Razorpay) before writing a
 * verified payment — nothing is trusted from the client.
 */
export async function POST(request: Request) {
  if (!mysqlConfigured()) {
    return NextResponse.json({ ok: false, error: "Database not configured." }, { status: 503 });
  }
  const token = await sessionToken();
  const session = token ? await activeSession(token) : null;
  if (!session) return NextResponse.json({ ok: false, error: "Please sign in." }, { status: 401 });
  const user = await getUserById(session.user_id);
  if (!user || !user.active) return NextResponse.json({ ok: false, error: "Account not active." }, { status: 403 });

  let body: { orderId?: string; paymentId?: string; signature?: string; periods?: Period[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Malformed request." }, { status: 400 });
  }
  const orderId = String(body.orderId ?? "");
  const paymentId = String(body.paymentId ?? "");
  const signature = String(body.signature ?? "");
  const periods = (body.periods ?? []).filter((p) => Number.isInteger(p?.year) && Number.isInteger(p?.month));

  if (!orderId || !paymentId || !signature || !periods.length) {
    return NextResponse.json({ ok: false, error: "Missing payment details." }, { status: 400 });
  }
  const credentials = await gatewayCredentials();
  if (!verifyCheckoutSignature({ orderId, paymentId, signature }, credentials.keySecret)) {
    return NextResponse.json(
      { ok: false, error: "This payment could not be verified. If money was debited, contact the office with your payment ID." },
      { status: 400 },
    );
  }

  const captured = await fetchRazorpayPayment(paymentId);
  if (!captured || captured.status !== "captured") {
    return NextResponse.json(
      { ok: false, error: "Razorpay has not captured this payment yet. Please wait a moment and refresh." },
      { status: 409 },
    );
  }
  if (captured.order_id && captured.order_id !== orderId) {
    return NextResponse.json({ ok: false, error: "Order mismatch." }, { status: 400 });
  }
  if (await tidExists(paymentId)) {
    return NextResponse.json({ ok: false, error: "This payment has already been recorded." }, { status: 409 });
  }
  const clash = await periodClash(user.villa, periods);
  if (clash) {
    return NextResponse.json(
      { ok: false, error: `${String(clash.month).padStart(2, "0")}/${clash.year} is already recorded.` },
      { status: 409 },
    );
  }

  const settings = await getSettings();
  const payment = await insertPayment({
    villa: user.villa,
    ownerName: user.ownerName,
    email: user.email,
    kind: "maintenance",
    periods,
    amount: captured.amount / 100,
    paidOn: new Date().toISOString().slice(0, 10),
    mode: "UPI",
    tid: paymentId,
    status: "verified",
    source: "gateway",
    note: "Paid online via Razorpay",
    reviewedBy: "Razorpay",
    gatewayOrderId: orderId,
    gatewayPaymentId: paymentId,
  });

  await logAuditRecord({
    actorId: user.id,
    actorName: user.ownerName,
    action: "payment.paid_online",
    target: `${user.villa} · ${paymentId}`,
    meta: `₹${payment.amount}`,
  });
  await bumpRevision();

  if (payment.email) {
    const reference = paymentCode(payment.villa, periods, settings.referencePrefix ?? "T");
    const mail = paymentReceiptEmail({
      ownerName: payment.ownerName,
      villa: payment.villa,
      amount: payment.amount,
      periods: periods.map((p) => `${String(p.month).padStart(2, "0")}/${p.year}`).join(", "),
      reference,
      paymentId,
      receiptUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/receipt/${payment.id}`,
      verifyUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/verify/${payment.id.replace(/-/g, "").slice(-10).toUpperCase()}?k=${receiptSignature(payment.id)}`,
    });
    await sendMail({ to: payment.email, ...mail });
  }

  return NextResponse.json({ ok: true, data: payment });
}
