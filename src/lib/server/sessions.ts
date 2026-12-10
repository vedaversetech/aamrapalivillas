import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { iso, one, rows, run } from "./db";
import { lookupGeo, type GeoPoint } from "./geo";
import { parseUserAgent } from "../session-info";
import type {
  ActiveSession,
  ActiveSessionAdmin,
  DeviceBlock,
  LoginEvent,
  LoginOutcome,
  SessionOverview,
} from "../types";
import type { SessionMeta } from "./auth";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const shortId = () => randomBytes(12).toString("hex");

/** Same browser + OS always produces the same key, so a block follows it. */
export function deviceKeyOf(userAgent: string) {
  return createHash("sha256").update(String(userAgent ?? "")).digest("hex");
}

function clientIp(headers: Headers) {
  const forwarded = headers.get("x-forwarded-for") ?? "";
  const candidate =
    forwarded.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    headers.get("cf-connecting-ip") ||
    headers.get("x-vercel-forwarded-for") ||
    "";
  const ip = candidate.trim();
  // Guard against junk in the header — we never want it in the database.
  return /^[0-9a-fA-F.:]{2,45}$/.test(ip) ? ip : "";
}

/** Reads the request headers into the session metadata we store on sign-in. */
export async function loginContext(request: Request): Promise<SessionMeta> {
  const ip = clientIp(request.headers);
  const userAgent = (request.headers.get("user-agent") ?? "").slice(0, 255);
  const agent = parseUserAgent(userAgent);
  const geo: GeoPoint | null = await lookupGeo(ip);
  return {
    ip,
    userAgent,
    device: agent.device,
    browser: agent.browser,
    os: agent.os,
    city: geo?.city ?? "",
    region: geo?.region ?? "",
    country: geo?.country ?? "",
    lat: geo?.lat ?? null,
    lon: geo?.lon ?? null,
  };
}

const num = (value: unknown) => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

function mapSession(row: Row, currentId: string | null): ActiveSession {
  return {
    id: String(row.public_id ?? ""),
    device: String(row.device || "Unknown"),
    browser: String(row.browser || "Unknown"),
    os: String(row.os || "Unknown"),
    ip: String(row.ip ?? ""),
    userAgent: String(row.user_agent ?? ""),
    city: String(row.city ?? ""),
    region: String(row.region ?? ""),
    country: String(row.country ?? ""),
    lat: num(row.lat),
    lon: num(row.lon),
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
    lastSeenAt: iso(row.last_seen_at),
    expiresAt: iso(row.expires_at) ?? new Date().toISOString(),
    current: String(row.public_id ?? "") === currentId,
  };
}

function mapEvent(row: Row): LoginEvent {
  return {
    id: String(row.id),
    at: iso(row.at) ?? new Date().toISOString(),
    outcome: (row.outcome ?? "success") as LoginOutcome,
    device: String(row.device || "Unknown"),
    browser: String(row.browser || "Unknown"),
    os: String(row.os || "Unknown"),
    ip: String(row.ip ?? ""),
    city: String(row.city ?? ""),
    region: String(row.region ?? ""),
    country: String(row.country ?? ""),
    lat: num(row.lat),
    lon: num(row.lon),
  };
}

export async function recordLoginEvent(userId: string, outcome: LoginOutcome, meta: SessionMeta) {
  await run(
    `INSERT INTO login_events
       (id, user_id, outcome, ip, device, browser, os, user_agent, city, region, country, lat, lon)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      shortId(),
      userId,
      outcome,
      meta.ip.slice(0, 45),
      meta.device.slice(0, 16),
      meta.browser.slice(0, 24),
      meta.os.slice(0, 24),
      meta.userAgent.slice(0, 255),
      meta.city.slice(0, 96),
      meta.region.slice(0, 96),
      meta.country.slice(0, 96),
      meta.lat,
      meta.lon,
    ],
  );
  // Keep the table small: only the last 20 sign-ins per account matter.
  await run(
    `DELETE FROM login_events WHERE user_id = ? AND id NOT IN (
       SELECT id FROM (SELECT id FROM login_events WHERE user_id = ? ORDER BY at DESC LIMIT 20) kept
     )`,
    [userId, userId],
  );
}

export async function isDeviceBlocked(userId: string, userAgent: string) {
  const row = await one<Row>("SELECT id FROM device_blocks WHERE user_id = ? AND device_key = ?", [
    userId,
    deviceKeyOf(userAgent),
  ]);
  return Boolean(row);
}

export async function sessionOverview(userId: string, currentId: string | null): Promise<SessionOverview> {
  const [sessionRows, eventRows, blockRows] = await Promise.all([
    rows<Row>(
      `SELECT * FROM sessions WHERE user_id = ? AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY COALESCE(last_seen_at, created_at) DESC`,
      [userId],
    ),
    rows<Row>("SELECT * FROM login_events WHERE user_id = ? ORDER BY at DESC LIMIT 10", [userId]),
    rows<Row>("SELECT * FROM device_blocks WHERE user_id = ? ORDER BY created_at DESC", [userId]),
  ]);

  return {
    sessions: sessionRows.map((row) => mapSession(row, currentId)),
    history: eventRows.map(mapEvent),
    blocks: blockRows.map(mapBlock),
    currentId,
  };
}

function mapBlock(row: Row): DeviceBlock {
  return {
    id: String(row.id),
    label: String(row.label ?? ""),
    device: String(row.device ?? "Unknown"),
    browser: String(row.browser ?? "Unknown"),
    os: String(row.os ?? "Unknown"),
    blockedBy: String(row.blocked_by_name ?? ""),
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
  };
}

/** Removes one session. The device is signed out on its next request. */
export async function revokeSession(userId: string, publicId: string) {
  const result = await run("DELETE FROM sessions WHERE user_id = ? AND public_id = ?", [userId, publicId]);
  return result.affectedRows > 0;
}

export async function revokeOtherSessions(userId: string, keepPublicId: string | null) {
  if (!keepPublicId) {
    const result = await run("DELETE FROM sessions WHERE user_id = ?", [userId]);
    return result.affectedRows;
  }
  const result = await run("DELETE FROM sessions WHERE user_id = ? AND public_id <> ?", [userId, keepPublicId]);
  return result.affectedRows;
}

/**
 * Blocking does two things: the session is signed out right away, and the
 * device itself is remembered so it cannot sign back in until it is unblocked.
 */
export async function blockSession(userId: string, publicId: string, blockedBy: string) {
  const session = await one<Row>("SELECT * FROM sessions WHERE user_id = ? AND public_id = ?", [userId, publicId]);
  if (!session) return false;
  const userAgent = String(session.user_agent ?? "");
  const label = [session.browser, session.os].filter(Boolean).join(" · ") || "Unknown device";
  await run(
    `INSERT INTO device_blocks (id, user_id, device_key, label, device, browser, os, blocked_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE label = VALUES(label), blocked_by_name = VALUES(blocked_by_name), created_at = NOW()`,
    [
      shortId(),
      userId,
      deviceKeyOf(userAgent),
      label.slice(0, 190),
      String(session.device ?? "").slice(0, 16),
      String(session.browser ?? "").slice(0, 24),
      String(session.os ?? "").slice(0, 24),
      blockedBy.slice(0, 120),
    ],
  );
  await run("DELETE FROM sessions WHERE user_id = ? AND user_agent = ?", [userId, userAgent]);
  return true;
}

export async function unblockDevice(userId: string, blockId: string) {
  const result = await run("DELETE FROM device_blocks WHERE user_id = ? AND id = ?", [userId, blockId]);
  return result.affectedRows > 0;
}

export async function allActiveSessions(currentId: string | null): Promise<ActiveSessionAdmin[]> {
  const result = await rows<Row>(
    `SELECT s.*, u.villa, u.owner_name, u.email, u.role
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE u.active = 1 AND s.expires_at > NOW()
      ORDER BY COALESCE(s.last_seen_at, s.created_at) DESC`,
  );
  return result.map((row) => ({
    ...mapSession(row, currentId),
    userId: String(row.user_id),
    villa: String(row.villa ?? ""),
    ownerName: String(row.owner_name ?? ""),
    email: String(row.email ?? ""),
    role: (row.role ?? "owner") as ActiveSessionAdmin["role"],
  }));
}
