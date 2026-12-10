import type { Period, RateEntry, SocietySettings } from "./types";

/**
 * Billing model for one month of a villa:
 *
 *   maintenance — the society rate that was in force in that month
 *   parking     — every four-wheeler beyond the first one, at the current rate
 *
 * Maintenance is effective-dated: raising the amount from January never changes
 * what an unpaid month from last year costs. Parking is a live setting because
 * it only applies to the months being paid now.
 */
export function extraVehicleCount(extraVehicles = 0) {
  return Math.max(0, Math.min(9, Math.floor(extraVehicles)));
}

export function periodKey(period: Period) {
  return `${period.year}-${String(period.month).padStart(2, "0")}`;
}

function sortedHistory(settings: SocietySettings): RateEntry[] {
  return (settings.rateHistory ?? [])
    .filter((entry) => /^\d{4}-\d{2}$/.test(entry?.from ?? "") && Number(entry.amount) > 0)
    .map((entry) => ({ from: entry.from, amount: Number(entry.amount) }))
    .sort((a, b) => a.from.localeCompare(b.from));
}

/**
 * The maintenance rate for a specific month. Before the first recorded rate we
 * fall back to the earliest one, so historic months are never billed at today's
 * price.
 */
export function rateForMonth(settings: SocietySettings, period: Period) {
  const key = periodKey(period);
  const history = sortedHistory(settings);
  if (!history.length) return settings.monthlyAmount;
  let applicable = history[0].amount;
  for (const entry of history) {
    if (entry.from <= key) applicable = entry.amount;
    else break;
  }
  return applicable;
}

/** The rate that applies to newly added months (the latest entry). */
export function currentRate(settings: SocietySettings) {
  const history = sortedHistory(settings);
  return history.length ? history[history.length - 1].amount : settings.monthlyAmount;
}

export function parkingMonthly(settings: SocietySettings, extraVehicles = 0) {
  return extraVehicleCount(extraVehicles) * Math.max(0, settings.parkingFee ?? 0);
}

export interface BillLine extends Period {
  maintenance: number;
  parking: number;
  total: number;
}

export interface Bill {
  months: number;
  maintenance: number;
  parking: number;
  perMonth: number;
  maintenanceTotal: number;
  parkingTotal: number;
  total: number;
  extraVehicles: number;
  lines: BillLine[];
}

/** The bill for a concrete list of months, priced month by month. */
export function billForPeriods(settings: SocietySettings, extraVehicles: number, periods: Period[]): Bill {
  const extra = extraVehicleCount(extraVehicles);
  const parking = extra * Math.max(0, settings.parkingFee ?? 0);
  const lines: BillLine[] = periods.map((period) => {
    const maintenance = rateForMonth(settings, period);
    return { ...period, maintenance, parking, total: maintenance + parking };
  });
  const maintenanceTotal = lines.reduce((sum, line) => sum + line.maintenance, 0);
  const parkingTotal = lines.reduce((sum, line) => sum + line.parking, 0);
  const first = lines[0]?.maintenance ?? currentRate(settings);
  return {
    months: periods.length,
    maintenance: first,
    parking,
    perMonth: first + parking,
    maintenanceTotal,
    parkingTotal,
    total: maintenanceTotal + parkingTotal,
    extraVehicles: extra,
    lines,
  };
}

/** Same shape, for callers that only know a month count (previews/summaries). */
export function billFor(settings: SocietySettings, extraVehicles: number, months: number) {
  const rate = currentRate(settings);
  const parking = parkingMonthly(settings, extraVehicles);
  const count = Math.max(0, months);
  return {
    months: count,
    maintenance: rate,
    parking,
    perMonth: rate + parking,
    maintenanceTotal: rate * count,
    parkingTotal: parking * count,
    total: (rate + parking) * count,
    extraVehicles: extraVehicleCount(extraVehicles),
    lines: [] as BillLine[],
  };
}
