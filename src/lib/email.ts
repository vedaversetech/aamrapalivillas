import "server-only";
import { SOCIETY } from "./config";

interface MailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendMail({ to, subject, html, text }: MailPayload) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? `${SOCIETY.name} <onboarding@resend.dev>`;

  if (!apiKey) {
    console.info(`[email:skipped] ${subject} → ${to}`);
    return { skipped: true as const };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], subject, html, text: text ?? undefined }),
  });

  if (!res.ok) {
    const detail = await res.text();
    console.error(`[email:failed] ${to} · ${res.status} ${detail}`);
    return { skipped: false as const, ok: false as const };
  }
  return { skipped: false as const, ok: true as const };
}

function shell(title: string, body: string) {
  return `<!doctype html><html><body style="margin:0;background:#f6f4ee;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#14211b">
  <div style="max-width:560px;margin:0 auto;background:#fffdf8;border:1px solid #e3ddd0;border-radius:18px;overflow:hidden">
    <div style="padding:22px 24px;border-bottom:1px dashed #d2c9b8">
      <img src="${SOCIETY.url}/logo-light.png" alt="${SOCIETY.name}" width="150" height="52" style="display:block;width:150px;height:auto;margin:0 0 12px" />
      <p style="margin:0;font-size:9px;line-height:1.5;letter-spacing:.14em;text-transform:uppercase;color:#64766c">${SOCIETY.legalName}</p>
      <h1 style="margin:6px 0 0;font-size:20px;letter-spacing:-.02em">${title}</h1>
    </div>
    <div style="padding:22px 24px;font-size:14px;line-height:1.6">${body}</div>
    <div style="padding:16px 24px;border-top:1px dashed #d2c9b8;font-size:11px;color:#64766c">
      Automated message from the ${SOCIETY.name} maintenance portal · ${SOCIETY.domain}. Please do not reply to this email.
    </div>
  </div></body></html>`;
}

export function reminderEmail(opts: {
  ownerName: string;
  villa: string;
  months: string[];
  amount: number;
  dueWindowTo: number;
  upiId: string;
  portalUrl: string;
  reference?: string;
  windowOpen?: boolean;
}) {
  const list = opts.months.map((month) => `<li>${month}</li>`).join("");
  return {
    subject: `Maintenance pending · ${opts.reference || `Villa ${opts.villa}`} · ${opts.months[0]}`,
    html: shell(
      "Maintenance reminder",
      `<p>Dear ${opts.ownerName},</p>
       <p>Our records show the following maintenance month(s) are still pending for <strong>Villa ${opts.villa}</strong>:</p>
       <ul style="padding-left:18px">${list}</ul>
       <p style="margin:18px 0;font-size:22px;font-weight:700">₹${opts.amount.toLocaleString("en-IN")}</p>
       <p>If you have already paid, record the payment in the portal so the office can verify it:</p>
       <p><a href="${opts.portalUrl}/pay" style="display:inline-block;background:#0d7a4b;color:#fff;padding:11px 18px;border-radius:10px;text-decoration:none;font-weight:600">Record payment</a></p>
       <p style="color:#64766c;font-size:12px">Dues are collected between the 1st and ${opts.dueWindowTo}th of every month. UPI: ${opts.upiId}</p>`,
    ),
  };
}

export function receiptEmail(opts: {
  ownerName: string;
  villa: string;
  amount: number;
  periods: string;
  tid: string;
  receiptUrl: string;
  reference?: string;
}) {
  return {
    subject: `${opts.reference || `Villa ${opts.villa}`} · ₹${opts.amount.toLocaleString("en-IN")} received`,
    html: shell(
      "Payment recorded",
      `<p>Dear ${opts.ownerName},</p>
       <p>We have recorded your maintenance payment for <strong>Villa ${opts.villa}</strong>.</p>
       <table style="width:100%;font-size:13px;margin:14px 0;border-collapse:collapse">
         <tr><td style="padding:6px 0;color:#64766c">Period</td><td style="text-align:right">${opts.periods}</td></tr>
         ${opts.reference ? `<tr><td style="padding:6px 0;color:#64766c">Reference</td><td style="text-align:right;font-family:ui-monospace,monospace">${opts.reference}</td></tr>` : ""}
         <tr><td style="padding:6px 0;color:#64766c">Transaction</td><td style="text-align:right;font-family:ui-monospace,monospace">${opts.tid}</td></tr>
         <tr><td style="padding:6px 0;color:#64766c">Amount</td><td style="text-align:right;font-weight:700">₹${opts.amount.toLocaleString("en-IN")}</td></tr>
       </table>
       <p><a href="${opts.receiptUrl}" style="display:inline-block;background:#0d7a4b;color:#fff;padding:11px 18px;border-radius:10px;text-decoration:none;font-weight:600">View receipt</a></p>
       <p style="color:#64766c;font-size:12px">Verification usually happens within a day. You can follow the status in My payments.</p>`,
    ),
  };
}

export function passwordResetEmail(opts: { ownerName: string; resetUrl: string }) {
  return {
    subject: `Reset your ${SOCIETY.name} portal password`,
    html: shell(
      "Reset your password",
      `<p>Dear ${opts.ownerName},</p>
       <p>We received a request to reset the password for your portal account. This link works once and expires in one hour.</p>
       <p style="margin:20px 0"><a href="${opts.resetUrl}" style="display:inline-block;background:#0d7a4b;color:#fff;padding:11px 18px;border-radius:10px;text-decoration:none;font-weight:600">Choose a new password</a></p>
       <p style="color:#64766c;font-size:12px">If you did not ask for this, you can ignore the email — your current password keeps working.</p>`,
    ),
  };
}

export function paymentReceiptEmail(opts: {
  ownerName: string;
  villa: string;
  amount: number;
  periods: string;
  reference: string;
  paymentId: string;
  receiptUrl: string;
  /** Public check page printed in the receipt QR. */
  verifyUrl?: string;
}) {
  return {
    subject: `${opts.reference} · ₹${opts.amount.toLocaleString("en-IN")} received`,
    html: shell(
      "Payment successful",
      `<p>Dear ${opts.ownerName},</p>
       <p>Your payment for <strong>Villa ${opts.villa}</strong> was received and verified automatically by Razorpay.</p>
       <table style="width:100%;font-size:13px;margin:14px 0;border-collapse:collapse">
         <tr><td style="padding:6px 0;color:#64766c">Period</td><td style="text-align:right">${opts.periods}</td></tr>
         <tr><td style="padding:6px 0;color:#64766c">Reference</td><td style="text-align:right;font-family:ui-monospace,monospace">${opts.reference}</td></tr>
         <tr><td style="padding:6px 0;color:#64766c">Payment ID</td><td style="text-align:right;font-family:ui-monospace,monospace">${opts.paymentId}</td></tr>
         <tr><td style="padding:6px 0;color:#64766c">Amount</td><td style="text-align:right;font-weight:700">₹${opts.amount.toLocaleString("en-IN")}</td></tr>
       </table>
       <p><a href="${opts.receiptUrl}" style="display:inline-block;background:#0d7a4b;color:#fff;padding:11px 18px;border-radius:10px;text-decoration:none;font-weight:600">View receipt</a></p>
       ${
         opts.verifyUrl
           ? `<p style="font-size:12px;color:#64766c;margin-top:14px">Anyone can confirm this receipt is genuine: <a href="${opts.verifyUrl}" style="color:#0d7a4b">${opts.verifyUrl}</a></p>`
           : ""
       }`,
    ),
  };
}

/**
 * Goes to the society office whenever an owner edits their own contact details,
 * so a wrong or hijacked address is noticed the same day.
 */
export function contactChangedEmail(opts: {
  ownerName: string;
  villa: string;
  actor: string;
  emailChanged: boolean;
  before: { email: string; mobiles: string[] };
  after: { email: string; mobiles: string[] };
}) {
  const rows = [
    opts.emailChanged
      ? `<tr><td style="padding:6px 0;color:#64766c">Email</td><td style="text-align:right"><s>${opts.before.email}</s> → <strong>${opts.after.email}</strong></td></tr>`
      : "",
    `<tr><td style="padding:6px 0;color:#64766c">Mobiles</td><td style="text-align:right">${
      opts.after.mobiles.length ? opts.after.mobiles.join(", ") : "none"
    }</td></tr>`,
    `<tr><td style="padding:6px 0;color:#64766c">Changed by</td><td style="text-align:right">${opts.actor}</td></tr>`,
  ].join("");
  return {
    subject: `Villa ${opts.villa} · contact details updated`,
    html: shell(
      "Contact details updated",
      `<p>An owner changed the contact details used to sign in to the portal.</p>
       <table style="width:100%;font-size:13px;margin:14px 0;border-collapse:collapse">${rows}</table>
       <p style="color:#64766c;font-size:12px">No action is needed if this was expected. If not, review the account in Society office → Team &amp; access.</p>`,
    ),
  };
}
