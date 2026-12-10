import "server-only";

/**
 * Approximate, city-level location for a sign-in — never street level, and never
 * stored for the current session's own display beyond the city name.
 *
 * Privacy notes:
 *  - Only the IP address is sent, to a public, key-less IP registry.
 *  - Local/private addresses are never looked up.
 *  - The result is cached in memory and coordinates are rounded to ~1 km.
 *  - Set `GEO_LOOKUP=off` to keep every IP on your own server.
 */
export interface GeoPoint {
  city: string;
  region: string;
  country: string;
  lat: number | null;
  lon: number | null;
}

const CACHE_LIMIT = 500;
const cache = new Map<string, GeoPoint | null>();

function disabled() {
  const flag = (process.env.GEO_LOOKUP ?? "on").toLowerCase();
  return flag === "off" || flag === "false" || flag === "0" || flag === "no";
}

/** Loopback, link-local, CGNAT and RFC1918 ranges cannot be geolocated. */
export function isPrivateIp(ip: string) {
  if (!ip) return true;
  const value = ip.replace(/^::ffff:/, "");
  if (value === "::1" || value === "localhost") return true;
  if (/^f[cd][0-9a-f]{2}:/i.test(value) || /^fe80:/i.test(value)) return true;
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  const [a, b] = parts.map(Number);
  if ([a, b].some((n) => Number.isNaN(n))) return false;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

function round(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.round(number * 100) / 100;
}

export async function lookupGeo(ip: string): Promise<GeoPoint | null> {
  if (disabled() || !ip || isPrivateIp(ip)) return null;
  if (cache.has(ip)) return cache.get(ip) ?? null;

  const base = (process.env.GEO_LOOKUP_URL ?? "https://ipwho.is").replace(/\/+$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1800);
  try {
    const response = await fetch(`${base}/${encodeURIComponent(ip)}`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(String(response.status));
    const body = (await response.json()) as {
      success?: boolean;
      city?: string;
      region?: string;
      country?: string;
      latitude?: number;
      longitude?: number;
    };
    if (body.success === false) throw new Error("lookup_failed");
    const point: GeoPoint = {
      city: String(body.city ?? "").slice(0, 96),
      region: String(body.region ?? "").slice(0, 96),
      country: String(body.country ?? "").slice(0, 96),
      lat: round(body.latitude),
      lon: round(body.longitude),
    };
    remember(ip, point);
    return point;
  } catch {
    // A failed lookup must never block a sign-in.
    remember(ip, null);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function remember(ip: string, point: GeoPoint | null) {
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(ip, point);
}
