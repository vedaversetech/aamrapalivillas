import type { ActiveSession, DeviceBlock, LoginEvent, SessionOverview } from "./types";

export type DeviceKind = "Desktop" | "Mobile" | "Tablet" | "Bot";

export interface ParsedAgent {
  device: DeviceKind | string;
  browser: string;
  os: string;
}

/**
 * Small, dependency-free user-agent reader. It only needs to be good enough to
 * tell an owner "this was Chrome on Android", so it stays deliberately simple.
 * Tablets are matched before mobile because every tablet UA also contains hints
 * of the mobile platform.
 */
export function parseUserAgent(raw: string | undefined | null): ParsedAgent {
  const ua = String(raw ?? "");
  if (!ua.trim()) return { device: "Unknown", browser: "Unknown", os: "Unknown" };

  if (/bot|crawler|spider|headless|facebookexternalhit|preview/i.test(ua)) {
    return { device: "Bot", browser: browserOf(ua), os: osOf(ua) };
  }

  const tablet = /iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
  const mobile = /Mobile|iPhone|iPod|Windows Phone|BlackBerry|Opera Mini|IEMobile/i.test(ua);

  return {
    device: tablet ? "Tablet" : mobile ? "Mobile" : "Desktop",
    browser: browserOf(ua),
    os: osOf(ua),
  };
}

function browserOf(ua: string) {
  // Order matters: several browsers claim to be Chrome or Safari in their UA.
  if (/Edg(e|A|iOS)?\//i.test(ua)) return "Edge";
  if (/OPR\/|Opera/i.test(ua)) return "Opera";
  if (/SamsungBrowser/i.test(ua)) return "Samsung Internet";
  if (/Firefox\/|FxiOS/i.test(ua)) return "Firefox";
  if (/Chrome\/|CriOS/i.test(ua)) return "Chrome";
  if (/Safari\//i.test(ua)) return "Safari";
  if (/curl\//i.test(ua)) return "curl";
  if (/PostmanRuntime/i.test(ua)) return "Postman";
  return "Unknown";
}

function osOf(ua: string) {
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Android/i.test(ua)) return "Android";
  if (/Windows NT 10/i.test(ua)) return "Windows";
  if (/Windows/i.test(ua)) return "Windows";
  if (/CrOS/i.test(ua)) return "ChromeOS";
  if (/Mac OS X|Macintosh/i.test(ua)) return "macOS";
  if (/Linux/i.test(ua)) return "Linux";
  return "Unknown";
}

/** "Chrome · Android" — the human label used in the sign-in activity list. */
export function agentLabel(agent: { browser: string; os: string }) {
  return [agent.browser, agent.os].filter((part) => part && part !== "Unknown").join(" · ") || "Unknown device";
}

/** Owners do not need to read a loopback address, so name it plainly. */
export function ipLabel(ip: string) {
  if (!ip) return "Unknown IP";
  if (ip === "::1" || ip === "127.0.0.1" || ip === "localhost") return "localhost";
  return ip;
}

export function placeLabel(entry: { city?: string; region?: string; country?: string }) {
  const parts = [entry.city, entry.region, entry.country].filter(Boolean) as string[];
  const unique = parts.filter((part, index) => parts.indexOf(part) === index);
  return unique.length ? unique.join(", ") : "Location not recorded";
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Demo/Firebase modes have no server-side session table, so we describe the
 * browser that is looking at the page. Everything here comes from the device
 * itself — nothing is invented.
 */
export function localSessionOverview(): SessionOverview {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const agent = parseUserAgent(ua);
  const now = Date.now();
  const session: ActiveSession = {
    id: "this-device",
    device: agent.device,
    browser: agent.browser,
    os: agent.os,
    ip: "Not tracked in preview mode",
    userAgent: ua.slice(0, 255),
    city: "",
    region: "",
    country: "",
    lat: null,
    lon: null,
    createdAt: new Date(now).toISOString(),
    lastSeenAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 7 * DAY).toISOString(),
    current: true,
  };
  const event: LoginEvent = {
    id: "this-device",
    at: new Date(now).toISOString(),
    outcome: "success",
    device: agent.device,
    browser: agent.browser,
    os: agent.os,
    ip: "",
    city: "",
    region: "",
    country: "",
    lat: null,
    lon: null,
  };
  return { sessions: [session], history: [event], blocks: [], currentId: session.id };
}

export function deviceLabel(block: Pick<DeviceBlock, "label">) {
  return block.label || "Unknown device";
}
