import type { SocietySettings } from "./types";

/**
 * Billing model for one month of a villa:
 *
 *   maintenance  — the flat society amount
 *   parking      — every four-wheeler beyond the first one, at the society rate
 *
 * Both are per month, so N selected months simply multiply the total.
 */
export function extraVehicleCount(extraVehicles = 0) {
  return Math.max(0, Math.min(9, Math.floor(extraVehicles)));
}

export function parkingMonthly(settings: SocietySettings, extraVehicles = 0) {
  return extraVehicleCount(extraVehicles) * Math.max(0, settings.parkingFee ?? 0);
}

export function monthlyTotal(settings: SocietySettings, extraVehicles = 0) {
  return settings.monthlyAmount + parkingMonthly(settings, extraVehicles);
}

export function billFor(settings: SocietySettings, extraVehicles: number, months: number) {
  const parking = parkingMonthly(settings, extraVehicles);
  const maintenance = settings.monthlyAmount;
  return {
    months: Math.max(0, months),
    maintenance,
    parking,
    perMonth: maintenance + parking,
    maintenanceTotal: maintenance * Math.max(0, months),
    parkingTotal: parking * Math.max(0, months),
    total: (maintenance + parking) * Math.max(0, months),
    extraVehicles: extraVehicleCount(extraVehicles),
  };
}
