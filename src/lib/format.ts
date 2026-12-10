import { MONTHS, MONTHS_SHORT } from "./config";
import type { Period } from "./types";

export function inr(amount: number, opts: { compact?: boolean } = {}) {
  if (opts.compact && Math.abs(amount) >= 100000) {
    return `₹${(amount / 100000).toFixed(amount % 100000 === 0 ? 0 : 1)}L`;
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function periodLabel(period: Period, short = true) {
  const label = short ? MONTHS_SHORT[period.month - 1] : MONTHS[period.month - 1];
  return `${label} ${period.year}`;
}

export function periodsLabel(periods: Period[]) {
  if (!periods.length) return "—";
  const sorted = [...periods].sort((a, b) => a.year - b.year || a.month - b.month);
  const groups = new Map<number, string[]>();
  for (const p of sorted) {
    const arr = groups.get(p.year) ?? [];
    arr.push(MONTHS_SHORT[p.month - 1]);
    groups.set(p.year, arr);
  }
  return [...groups.entries()].map(([year, months]) => `${months.join(", ")} ${year}`).join(" · ");
}

export function formatDate(iso: string, style: "short" | "long" | "full" = "short") {
  if (!iso) return "—";
  const date = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(date.getTime())) return iso;
  if (style === "full") {
    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: style === "long" ? "long" : "short",
    year: "numeric",
  });
}

export function relativeTime(iso: string) {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

/** "in 6d" / "in 3h" — for session expiry, which is always in the future. */
export function futureTime(iso: string) {
  const diff = new Date(iso).getTime() - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return "expired";
  const mins = Math.round(diff / 60000);
  if (mins < 60) return `in ${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `in ${hrs}h`;
  return `in ${Math.round(hrs / 24)}d`;
}

export function todayISO() {
  const now = new Date();
  const ist = new Date(now.getTime() + (330 + now.getTimezoneOffset()) * 60000);
  return ist.toISOString().slice(0, 10);
}

export function monthKey(period: Period) {
  return `${period.year}-${String(period.month).padStart(2, "0")}`;
}

export function periodFromDate(date = new Date()): Period {
  const ist = new Date(date.getTime() + (330 + date.getTimezoneOffset()) * 60000);
  return { year: ist.getFullYear(), month: ist.getMonth() + 1 };
}

export function formatMobile(value: string) {
  const digits = value.replace(/\D/g, "").slice(-10);
  if (digits.length !== 10) return value;
  return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
}

export function maskEmail(email: string) {
  if (!email?.includes("@")) return email || "—";
  const [user, domain] = email.split("@");
  const head = user.slice(0, 2);
  const tail = user.length > 3 ? user.slice(-1) : "";
  return `${head}${"*".repeat(Math.max(3, user.length - 3))}${tail}@${domain}`;
}

/** Storage/URL-safe villa key — "42/1" becomes "42-1". */
export function villaSlug(villa: string) {
  return villa.replace(/[^a-zA-Z0-9]+/g, "-");
}

/**
 * Month initials used in the society's payment reference:
 * Jan..Dec → J F M A M J J A S O N D
 */
export const MONTH_CODES = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"] as const;

/**
 * Compact reference the office can trace in one glance, e.g.
 *   one month   → "T 25 D 2026"      (Triplex 25, December 2026)
 *   many months → "T 25 JFMAMJJASOND 2026"
 *   two years   → "T 25 D 2025 J 2026"
 * The leading letter is the villa-type prefix from settings ("T" by default).
 */
export function paymentCode(villa: string, periods: Period[], prefix = "T") {
  const villaPart = villa.trim().replace(/[/\\]+/g, "-") || "—";
  const byYear = new Map<number, Set<number>>();
  for (const period of periods) {
    if (!byYear.has(period.year)) byYear.set(period.year, new Set());
    byYear.get(period.year)!.add(period.month);
  }
  const parts = [...byYear.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, months]) => {
      const codes = [...months].sort((a, b) => a - b).map((month) => MONTH_CODES[month - 1] ?? "").join("");
      return `${codes} ${year}`;
    });
  const head = [prefix.trim(), villaPart].filter(Boolean).join(" ");
  return [head, ...parts].filter(Boolean).join(" ");
}
