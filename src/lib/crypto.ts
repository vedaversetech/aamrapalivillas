import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Small AES-256-GCM wrapper for the handful of secrets the office types into
 * the admin panel (Razorpay key secret, webhook secret). They are never sent
 * back to a browser — only masked previews leave the server.
 *
 * The key comes from `APP_SECRET`. If it is not set we fall back to the MySQL
 * password so a fresh install still encrypts at rest; set APP_SECRET in
 * production and keep it stable — changing it makes stored secrets unreadable.
 *
 * Node-only (uses node:crypto) — never import this from a client component.
 */
function key() {
  const material =
    process.env.APP_SECRET || process.env.MYSQL_PASSWORD || "aamrapali-portal-local-development-key";
  return createHash("sha256").update(material).digest();
}

export function encryptSecret(plain: string) {
  if (!plain) return "";
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(stored: string) {
  if (!stored) return "";
  const [version, ivPart, tagPart, dataPart] = stored.split(":");
  if (version !== "v1" || !ivPart || !tagPart || !dataPart) return "";
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivPart, "base64"));
    decipher.setAuthTag(Buffer.from(tagPart, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64")), decipher.final()]).toString("utf8");
  } catch {
    // Wrong APP_SECRET or corrupted row — treat as "not configured" instead of crashing.
    return "";
  }
}

/** "rzp_live_9Xk2…fA31" — enough to recognise a key, useless to an attacker. */
export function maskSecret(value: string) {
  const text = String(value ?? "");
  if (!text) return "";
  if (text.length <= 8) return "•".repeat(text.length);
  return `${text.slice(0, 8)}${"•".repeat(Math.min(12, Math.max(4, text.length - 12)))}${text.slice(-4)}`;
}
