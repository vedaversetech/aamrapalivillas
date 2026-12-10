import { NextResponse } from "next/server";
import { adminConfigured, adminDb } from "@/lib/firebase-admin";
import { sendMail, reminderEmail } from "@/lib/email";
import { MONTHS_SHORT } from "@/lib/config";
import { paymentCode } from "@/lib/format";

export const runtime = "nodejs";
export const maxDuration = 60;

const DEFAULT_AMOUNT = 1200;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (secret && header !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!adminConfigured()) {
    return NextResponse.json({ ok: false, reason: "firebase-admin not configured" }, { status: 501 });
  }

  const now = new Date();
  const ist = new Date(now.getTime() + 330 * 60 * 1000 + now.getTimezoneOffset() * 60000);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;

  const db = adminDb();
  const [settingsSnap, paymentsSnap, usersSnap] = await Promise.all([
    db.doc("settings/society").get(),
    db.collection("payments").where("status", "==", "verified").get(),
    db.collection("users").where("active", "==", true).get(),
  ]);

  const settings = settingsSnap.data() ?? {};
  const amount = Number(settings.monthlyAmount ?? DEFAULT_AMOUNT);
  const dueWindowTo = Number(settings.dueWindowTo ?? 10);
  const upiId = String(settings.upiId ?? "amrapali.resicom@upi");
  const reminderEnabled = settings.reminderEmails !== false;
  const portalUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://amrapali-portal.vercel.app";

  if (!reminderEnabled) {
    return NextResponse.json({ ok: true, skipped: "reminders disabled" });
  }

  const paid = new Set<string>();
  for (const doc of paymentsSnap.docs) {
    const data = doc.data();
    const periods = Array.isArray(data.periods) ? data.periods : [];
    if (periods.some((p: { year: number; month: number }) => p.year === year && p.month === month)) {
      paid.add(String(data.villa));
    }
  }

  let sent = 0;
  let failed = 0;
  for (const doc of usersSnap.docs) {
    const user = doc.data();
    const villa = String(user.villa ?? "");
    const email = String(user.email ?? "");
    if (!villa || !email || paid.has(villa)) continue;

    const mail = reminderEmail({
      ownerName: String(user.ownerName ?? "Owner"),
      villa,
      months: [`${MONTHS_SHORT[month - 1]} ${year}`],
      reference: paymentCode(villa, [{ year, month }]),
      amount,
      dueWindowTo,
      upiId,
      portalUrl,
    });
    const result = await sendMail({ to: email, ...mail });
    if (result.skipped || result.ok) sent++;
    else failed++;
  }

  return NextResponse.json({
    ok: true,
    month: `${MONTHS_SHORT[month - 1]} ${year}`,
    remindersSent: sent,
    failed,
    villasPaid: paid.size,
  });
}
