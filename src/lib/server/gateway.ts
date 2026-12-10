import "server-only";
import { iso, one, run } from "./db";
import { decryptSecret, encryptSecret, maskSecret } from "../crypto";
import type { GatewayStatus } from "../types";

/**
 * Razorpay credentials can live in two places:
 *
 *   1. the `gateway_config` table — typed in by an admin in the portal, encrypted
 *      at rest, which is the normal path for this society;
 *   2. environment variables — kept so an older deployment (or a Vercel preview
 *      project) keeps working without touching the database.
 *
 * The database always wins when it holds a key id. Secrets are never returned
 * to the browser; only masked previews are.
 */
export interface GatewayCredentials {
  provider: "razorpay";
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  enabled: boolean;
  testMode: boolean;
  source: "database" | "environment" | "none";
}

export type { GatewayStatus };

const CACHE_MS = 5_000;
let cache: { at: number; value: GatewayCredentials } | null = null;

export function forgetGatewayCache() {
  cache = null;
}

function fromEnvironment(): GatewayCredentials {
  const keyId = process.env.RAZORPAY_KEY_ID ?? "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET ?? "";
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "";
  const configured = Boolean(keyId && keySecret);
  return {
    provider: "razorpay",
    keyId,
    keySecret,
    webhookSecret,
    enabled: configured,
    testMode: keyId.startsWith("rzp_test_"),
    source: configured ? "environment" : "none",
  };
}

export async function gatewayCredentials(): Promise<GatewayCredentials> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;

  let value: GatewayCredentials;
  try {
    const row = await one<Record<string, unknown>>("SELECT * FROM gateway_config WHERE id = 1");
    const keyId = String(row?.key_id ?? "");
    const keySecret = decryptSecret(String(row?.key_secret ?? ""));
    if (row && keyId && keySecret) {
      value = {
        provider: "razorpay",
        keyId,
        keySecret,
        webhookSecret: decryptSecret(String(row?.webhook_secret ?? "")),
        enabled: Boolean(row.enabled),
        testMode: keyId.startsWith("rzp_test_"),
        source: "database",
      };
    } else {
      value = fromEnvironment();
    }
  } catch {
    value = fromEnvironment();
  }

  cache = { at: Date.now(), value };
  return value;
}

export async function gatewayStatus(): Promise<GatewayStatus> {
  const credentials = await gatewayCredentials();
  const row = await one<Record<string, unknown>>("SELECT * FROM gateway_config WHERE id = 1");
  const fromDb = credentials.source === "database";

  return {
    provider: "razorpay",
    configured: Boolean(credentials.keyId && credentials.keySecret),
    enabled: Boolean(credentials.keyId && credentials.keySecret && credentials.enabled),
    testMode: credentials.testMode,
    source: credentials.source,
    keyIdMasked: maskSecret(credentials.keyId),
    webhookConfigured: Boolean(credentials.webhookSecret),
    verifiedAt: fromDb ? iso(row?.verified_at) : undefined,
    verifiedBy: fromDb ? String(row?.verified_by ?? "") || undefined : undefined,
    updatedBy: fromDb ? String(row?.updated_by ?? "") || undefined : undefined,
    updatedAt: fromDb ? iso(row?.updated_at) : undefined,
  };
}

export interface GatewayPatch {
  keyId?: string;
  /** Blank keeps the stored secret — the browser never receives the real one. */
  keySecret?: string;
  webhookSecret?: string;
  enabled?: boolean;
}

export async function saveGatewayConfig(patch: GatewayPatch, actorName: string) {
  const current = await one<Record<string, unknown>>("SELECT * FROM gateway_config WHERE id = 1");
  // An empty field means "keep what is stored" — the browser never receives the
  // real secret, so blank inputs are the normal case after the first save.
  const keyId = patch.keyId ? String(patch.keyId).trim() : String(current?.key_id ?? "");
  const keySecret =
    patch.keySecret !== undefined && patch.keySecret !== ""
      ? encryptSecret(String(patch.keySecret).trim())
      : String(current?.key_secret ?? "");
  const webhookSecret =
    patch.webhookSecret !== undefined && patch.webhookSecret !== ""
      ? encryptSecret(String(patch.webhookSecret).trim())
      : String(current?.webhook_secret ?? "");

  const enabled =
    patch.enabled !== undefined ? (patch.enabled ? 1 : 0) : current ? Number(current.enabled) : 1;

  await run(
    `INSERT INTO gateway_config (id, provider, key_id, key_secret, webhook_secret, enabled, updated_by, updated_at)
     VALUES (1, 'razorpay', ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE key_id = VALUES(key_id), key_secret = VALUES(key_secret),
       webhook_secret = VALUES(webhook_secret), enabled = VALUES(enabled),
       updated_by = VALUES(updated_by), updated_at = NOW()`,
    [keyId, keySecret, webhookSecret, enabled, actorName.slice(0, 120)],
  );
  forgetGatewayCache();
  return gatewayStatus();
}

/** Wipes the stored credentials; environment keys (if any) take over again. */
export async function clearGatewayConfig(actorName: string) {
  await run("DELETE FROM gateway_config WHERE id = 1");
  void actorName;
  forgetGatewayCache();
  return gatewayStatus();
}

export async function markGatewayVerified(actorName: string) {
  await run("UPDATE gateway_config SET verified_at = NOW(), verified_by = ? WHERE id = 1", [
    actorName.slice(0, 120),
  ]);
  forgetGatewayCache();
}
