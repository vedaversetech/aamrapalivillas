import { MONTHS_SHORT } from "./config";
import { monthKey } from "./format";
import type { Drive, Payment, Period } from "./types";

export type PeriodState = "paid" | "review" | "due" | "upcoming";

export const STATE_META: Record<PeriodState, { label: string; tone: string }> = {
  paid: { label: "Paid", tone: "success" },
  review: { label: "In review", tone: "warn" },
  due: { label: "Due", tone: "danger" },
  upcoming: { label: "Upcoming", tone: "muted" },
};

/** Verified payments count as paid; pending ones as in-review. */
export function stateIndex(payments: Payment[]) {
  const map = new Map<string, PeriodState>();
  for (const payment of payments) {
    if (payment.kind !== "maintenance") continue;
    for (const period of payment.periods) {
      const key = monthKey(period);
      const next = payment.status === "verified" ? "paid" : payment.status === "pending" ? "review" : null;
      if (!next) continue;
      if (map.get(key) === "paid") continue;
      map.set(key, next);
    }
  }
  return map;
}

export function yearGrid(
  payments: Payment[],
  year: number,
  opts: {
    monthlyAmount: number;
    current?: Period;
    graceDays?: number;
    allowFuture?: boolean;
    /** Rate in force for a month — keeps the calendar honest after a rate change. */
    rateFor?: (period: Period) => number;
  },
) {
  const current = opts.current ?? currentPeriod();
  const index = stateIndex(payments);
  return Array.from({ length: 12 }, (_, i) => {
    const period: Period = { year, month: i + 1 };
    const recorded = index.get(monthKey(period));
    const isPast = year < current.year || (year === current.year && i + 1 < current.month);
    const isNow = year === current.year && i + 1 === current.month;
    // Next year is opened for advance payment, so its months are payable too.
    const state: PeriodState =
      recorded ?? (isNow || isPast || opts.allowFuture ? "due" : "upcoming");
    return {
      period,
      short: MONTHS_SHORT[i],
      state,
      amount: opts.rateFor ? opts.rateFor(period) : opts.monthlyAmount,
    };
  });
}

export function currentPeriod(): Period {
  const now = new Date();
  const ist = new Date(now.getTime() + (330 + now.getTimezoneOffset()) * 60000);
  return { year: ist.getFullYear(), month: ist.getMonth() + 1 };
}

export interface DuesSummary {
  paidCount: number;
  dueCount: number;
  reviewCount: number;
  dueAmount: number;
  paidAmount: number;
  totalLifetime: number;
  arrears: Period[];
}

/** Records begin in July 2024 — the first month the digital sheet tracked. */
export const LEDGER_START: Period = { year: 2024, month: 7 };

export function summarize(
  payments: Payment[],
  opts: {
    monthlyAmount: number;
    fromPeriod?: Period;
    toPeriod?: Period;
    /** Rate in force for a given month — defaults to the flat monthlyAmount. */
    rateFor?: (period: Period) => number;
  },
) {
  const rateOf = opts.rateFor ?? (() => opts.monthlyAmount);
  const to = opts.toPeriod ?? currentPeriod();
  const from = opts.fromPeriod ?? LEDGER_START;
  const index = stateIndex(payments.filter((p) => p.kind === "maintenance"));
  let paidCount = 0;
  let dueCount = 0;
  let reviewCount = 0;
  let dueAmount = 0;
  let paidAmount = 0;
  const arrears: Period[] = [];

  for (let year = from.year; year <= to.year; year++) {
    for (let month = 1; month <= 12; month++) {
      if (year === from.year && month < from.month) continue;
      if (year > to.year || (year === to.year && month > to.month)) continue;
      const period = { year, month };
      const state = index.get(monthKey(period));
      const rate = rateOf(period);
      if (state === "paid") {
        paidCount++;
        paidAmount += rate;
      } else if (state === "review") reviewCount++;
      else {
        dueCount++;
        dueAmount += rate;
        arrears.push(period);
      }
    }
  }

  const verified = payments.filter((p) => p.status === "verified");
  return {
    paidCount,
    dueCount,
    reviewCount,
    dueAmount,
    paidAmount,
    totalLifetime: verified.reduce((sum, p) => sum + p.amount, 0),
    arrears,
  } satisfies DuesSummary;
}

export function monthStatusFor(
  payments: Payment[],
  period: Period,
  monthlyAmount: number,
  rateFor?: (period: Period) => number,
): { state: PeriodState; amount: number } {
  const index = stateIndex(payments);
  const state = index.get(monthKey(period)) ?? "due";
  return { state, amount: rateFor ? rateFor(period) : monthlyAmount };
}

export function driveProgress(payments: Payment[], drive: Drive) {
  const contributions = payments.filter(
    (p) => p.driveId === drive.id && p.status === "verified",
  );
  return {
    collected: contributions.reduce((sum, p) => sum + p.amount, 0),
    contributors: new Set(contributions.map((p) => p.villa)).size,
    contributions,
  };
}

export function monthlyCollectionSeries(payments: Payment[], year: number) {
  const monthTotals = Array.from({ length: 12 }, () => 0);
  for (const payment of payments) {
    if (payment.status !== "verified") continue;
    const date = new Date(payment.paidOn);
    if (date.getFullYear() !== year) continue;
    monthTotals[date.getMonth()] += payment.amount;
  }
  return monthTotals;
}

export function nextDueLabel(arrears: Period[]) {
  if (!arrears.length) return "All clear";
  const oldest = [...arrears].sort((a, b) => a.year - b.year || a.month - b.month)[0];
  return `${MONTHS_SHORT[oldest.month - 1]} ${oldest.year}`;
}

export interface VillaRollup {
  villa: string;
  name: string;
  paidCount: number;
  dueCount: number;
  dueAmount: number;
  paidAmount: number;
  lifetime: number;
  lastPaidOn?: string;
  arrears: Period[];
}

/** "2026-12" → { year: 2026, month: 12 }; anything else is ignored. */
export function periodFromKey(key?: string | null): Period | null {
  if (!key) return null;
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(key);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]) };
}

export function villaRollups(
  payments: Payment[],
  villas: { number: string; name: string; billingFrom?: string | null }[],
  monthlyAmount: number,
  fromPeriod: Period = LEDGER_START,
  rateFor?: (period: Period) => number,
): VillaRollup[] {
  return villas.map((villa) => {
    const own = payments.filter((p) => p.villa === villa.number);
    // A villa added later only owes from its own first month.
    const ownStart = periodFromKey(villa.billingFrom);
    const start =
      ownStart && (ownStart.year > fromPeriod.year || (ownStart.year === fromPeriod.year && ownStart.month > fromPeriod.month))
        ? ownStart
        : fromPeriod;
    const summary = summarize(own, { monthlyAmount, fromPeriod: start, rateFor });
    return {
      villa: villa.number,
      name: villa.name,
      paidCount: summary.paidCount,
      dueCount: summary.dueCount,
      dueAmount: summary.dueAmount,
      paidAmount: summary.paidAmount,
      lifetime: summary.totalLifetime,
      lastPaidOn: own
        .filter((p) => p.status === "verified")
        .map((p) => p.paidOn)
        .sort()
        .at(-1),
      arrears: summary.arrears,
    };
  });
}

export function lastMonthsSeries(payments: Payment[], count = 12) {
  const now = currentPeriod();
  const points: { label: string; year: number; month: number; total: number }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(now.year, now.month - 1 - i, 1);
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const total = payments
      .filter((p) => {
        if (p.status !== "verified") return false;
        const paid = new Date(p.paidOn);
        return paid.getFullYear() === year && paid.getMonth() + 1 === month;
      })
      .reduce((sum, p) => sum + p.amount, 0);
    points.push({ label: MONTHS_SHORT[month - 1], year, month, total });
  }
  return points;
}
