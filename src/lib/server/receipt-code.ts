import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Every receipt carries a short signature of its payment id, so the QR on the
 * paper can be checked against the society's own secret. A receipt id alone is
 * an unguessable UUID, but the signature is what proves the paper was issued by
 * this portal rather than typed by someone who copied an id.
 *
 * Node-only — never import this from a client component.
 */
function secret() {
  const material =
    process.env.APP_SECRET || process.env.MYSQL_PASSWORD || "aamrapali-portal-local-development-key";
  return createHash("sha256").update(`receipt:${material}`).digest();
}

/** 16 base64url characters — short enough to print, long enough to be unforgeable. */
export function receiptSignature(paymentId: string) {
  return createHmac("sha256", secret()).update(paymentId).digest("base64url").slice(0, 16);
}

export function receiptSignatureValid(paymentId: string, given: string | null | undefined) {
  const expected = Buffer.from(receiptSignature(paymentId));
  const actual = Buffer.from(String(given ?? ""));
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

/** Human-readable receipt number printed on the paper. */
export function receiptNumber(paymentId: string) {
  return paymentId.replace(/-/g, "").slice(-10).toUpperCase();
}
