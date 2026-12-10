import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { adminConfigured, adminDb } from "@/lib/firebase-admin";
import { sendMail, receiptEmail } from "@/lib/email";
import { paymentCode } from "@/lib/format";

export const runtime = "nodejs";

/**
 * Optional gateway hook: when a Razorpay payment is captured we create a verified
 * payment automatically — no manual proof upload for the owner.
 * Configure the Razorpay webhook to POST here and set RAZORPAY_WEBHOOK_SECRET.
 */
export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook not configured" }, { status: 501 });

  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  const expected = createHmac("sha256", secret).update(raw).digest("hex");

  const valid =
    signature.length === expected.length &&
    timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  if (!valid) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  if (!adminConfigured()) return NextResponse.json({ error: "Admin not configured" }, { status: 501 });

  const event = JSON.parse(raw) as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          amount?: number;
          notes?: Record<string, string>;
          created_at?: number;
        };
      };
    };
  };

  if (event.event !== "payment.captured") {
    return NextResponse.json({ ok: true, ignored: event.event });
  }

  const entity = event.payload?.payment?.entity;
  if (!entity?.id || !entity.amount) {
    return NextResponse.json({ error: "Malformed payload" }, { status: 400 });
  }

  const notes = entity.notes ?? {};
  const villa = notes.villa;
  if (!villa) return NextResponse.json({ error: "Missing villa note" }, { status: 400 });

  const db = adminDb();
  const existing = await db.collection("payments").where("tid", "==", entity.id).limit(1).get();
  if (!existing.empty) return NextResponse.json({ ok: true, duplicate: true });

  const periods = (notes.periods ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      const [year, month] = value.split("-").map(Number);
      return { year, month };
    })
    .filter((p) => Number.isInteger(p.year) && Number.isInteger(p.month));

  const userSnap = await db.collection("users").where("villa", "==", villa).limit(1).get();
  const user = userSnap.empty ? {} : userSnap.docs[0].data();
  const paidOn = new Date((entity.created_at ?? Math.floor(Date.now() / 1000)) * 1000)
    .toISOString()
    .slice(0, 10);

  const payment = {
    villa,
    ownerName: String(user.ownerName ?? notes.name ?? ""),
    email: String(user.email ?? ""),
    kind: notes.kind ?? "maintenance",
    driveId: notes.driveId ?? null,
    periods,
    amount: entity.amount / 100,
    paidOn,
    mode: "UPI",
    tid: entity.id,
    status: "verified",
    source: "gateway",
    note: "Auto-verified by payment gateway",
    createdAt: new Date().toISOString(),
  };

  const ref = await db.collection("payments").add(payment);

  if (payment.email) {
    const mail = receiptEmail({
      ownerName: payment.ownerName || "Owner",
      villa,
      amount: payment.amount,
      periods: periods.map((p) => `${p.month}/${p.year}`).join(", "),
      reference: paymentCode(villa, periods),
      tid: entity.id,
      receiptUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/receipt/${ref.id}`,
    });
    await sendMail({ to: payment.email, ...mail });
  }

  return NextResponse.json({ ok: true, id: ref.id });
}
