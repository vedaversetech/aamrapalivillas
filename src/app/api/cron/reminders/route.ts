import { NextResponse } from "next/server";
import { mysqlConfigured } from "@/lib/server/db";
import { getSettings, listPayments, listUsers } from "@/lib/server/store";
import { paymentCode } from "@/lib/format";
import { rateForMonth } from "@/lib/billing";
import { reminderEmail, sendMail } from "@/lib/email";
import { MONTHS_SHORT } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily reminder job. On Hostinger, add a cron job in hPanel:
 *   curl -s -H "Authorization: Bearer $CRON_SECRET" https://aamrapalivillas.org.in/api/cron/reminders
 * (or keep the Vercel cron in vercel.json).
 */
export async function GET(request: Request) {
  if (!mysqlConfigured()) {
    return NextResponse.json({ ok: false, error: "Database not configured." }, { status: 503 });
  }
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const header = request.headers.get("authorization") ?? "";
    const url = new URL(request.url);
    const provided = header.replace(/^Bearer\s+/i, "") || url.searchParams.get("secret") || "";
    if (provided !== secret) {
      return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
    }
  }

  const settings = await getSettings();
  if (!settings.reminderEmails) {
    return NextResponse.json({ ok: true, skipped: "reminders disabled" });
  }

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const withinWindow = now.getDate() >= settings.dueWindowFrom;

  const payments = await listPayments();
  const paid = new Set(
    payments
      .filter(
        (payment) =>
          payment.status === "verified" &&
          payment.periods.some((period) => period.year === year && period.month === month),
      )
      .map((payment) => payment.villa),
  );

  const users = await listUsers();
  let sent = 0;
  let failed = 0;

  for (const user of users) {
    if (!user.active || !user.email) continue;
    if (paid.has(user.villa)) continue;

    const mail = reminderEmail({
      ownerName: user.ownerName,
      villa: user.villa,
      months: [`${MONTHS_SHORT[month - 1]} ${year}`],
      reference: paymentCode(user.villa, [{ year, month }], settings.referencePrefix ?? "T"),
      amount: rateForMonth(settings, { year, month }) + (user.extraVehicles ?? 0) * settings.parkingFee,
      dueWindowTo: settings.dueWindowTo,
      upiId: settings.upiId,
      portalUrl: process.env.NEXT_PUBLIC_APP_URL ?? "",
      windowOpen: withinWindow,
    });
    const result = await sendMail({ to: user.email, ...mail });
    if (result.skipped || result.ok) sent += 1;
    else failed += 1;
  }

  return NextResponse.json({
    ok: true,
    month: `${MONTHS_SHORT[month - 1]} ${year}`,
    remindersSent: sent,
    failed,
    villasPaid: paid.size,
  });
}
