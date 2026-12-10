import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { gatewayCredentials } from "./gateway";

/**
 * Thin Razorpay REST client. Credentials come from `gateway.ts`, which reads the
 * encrypted database row first and falls back to environment variables.
 */

/** Rejects as soon as Razorpay answers, so a slow bank never hangs the page. */
const TIMEOUT_MS = 15_000;

function authHeader(keyId: string, keySecret: string) {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt?: string;
  status: string;
}

/** Creates a Razorpay order. Amount must already be in paise. */
export async function createRazorpayOrder(input: {
  amount: number;
  receipt: string;
  notes: Record<string, string>;
}): Promise<RazorpayOrder> {
  const { keyId, keySecret } = await gatewayCredentials();
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: authHeader(keyId, keySecret) },
    body: JSON.stringify({
      amount: Math.round(input.amount),
      currency: "INR",
      receipt: input.receipt,
      notes: input.notes,
      payment_capture: 1,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Razorpay order failed (${response.status}): ${detail.slice(0, 300)}`);
  }
  return (await response.json()) as RazorpayOrder;
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Signature returned by Razorpay Checkout: HMAC_SHA256(order_id|payment_id, key_secret). */
export function verifyCheckoutSignature(
  input: { orderId: string; paymentId: string; signature: string },
  keySecret: string,
) {
  if (!keySecret) return false;
  const expected = createHmac("sha256", keySecret).update(`${input.orderId}|${input.paymentId}`).digest("hex");
  return safeEqual(expected, input.signature);
}

/** Webhook signature: HMAC_SHA256(raw_body, webhook_secret). */
export function verifyWebhookSignature(rawBody: string, signature: string | null, webhookSecret: string) {
  if (!webhookSecret || !signature) return false;
  const expected = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  return safeEqual(expected, signature);
}

export async function fetchRazorpayPayment(paymentId: string) {
  const { keyId, keySecret } = await gatewayCredentials();
  const response = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}`, {
    headers: { authorization: authHeader(keyId, keySecret) },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) return null;
  return (await response.json()) as {
    id: string;
    order_id: string;
    amount: number;
    status: string;
    method?: string;
    notes?: Record<string, string>;
  };
}

/**
 * Read-only credential check used by the admin panel's "Test connection".
 * Calling GET /v1/payments creates nothing, so it is safe to press any time.
 */
export async function checkRazorpayCredentials(input: { keyId: string; keySecret: string }) {
  const response = await fetch("https://api.razorpay.com/v1/payments?count=1", {
    headers: { authorization: authHeader(input.keyId, input.keySecret) },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.ok) return { ok: true as const };
  if (response.status === 401) {
    return {
      ok: false as const,
      error: "Razorpay rejected these keys. Copy the Key ID and Key Secret again from Dashboard → Account & Settings → API Keys.",
    };
  }
  return {
    ok: false as const,
    error: `Razorpay answered with ${response.status}. Check that the account is active and try again.`,
  };
}
