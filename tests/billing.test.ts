import { describe, expect, it } from "vitest";
import { billForPeriods, currentRate, rateForMonth } from "@/lib/billing";
import { DEFAULT_SETTINGS } from "@/lib/config";
import type { SocietySettings } from "@/lib/types";

const settings: SocietySettings = {
  ...DEFAULT_SETTINGS,
  monthlyAmount: 1200,
  parkingFee: 500,
  rateHistory: [
    { from: "2024-07", amount: 1000 },
    { from: "2025-01", amount: 1200 },
    { from: "2027-01", amount: 1500 },
  ],
};

const month = (year: number, m: number) => ({ year, month: m });

describe("rateForMonth", () => {
  it("bills each month at the rate that was in force then", () => {
    expect(rateForMonth(settings, month(2024, 8))).toBe(1000);
    expect(rateForMonth(settings, month(2024, 12))).toBe(1000);
    expect(rateForMonth(settings, month(2025, 1))).toBe(1200);
    expect(rateForMonth(settings, month(2026, 12))).toBe(1200);
    expect(rateForMonth(settings, month(2027, 1))).toBe(1500);
  });

  it("uses the earliest rate for months before any recorded change", () => {
    expect(rateForMonth(settings, month(2023, 5))).toBe(1000);
  });

  it("falls back to the flat amount when no history exists", () => {
    expect(rateForMonth({ ...settings, rateHistory: [] }, month(2026, 2))).toBe(1200);
    expect(currentRate({ ...settings, rateHistory: [] })).toBe(1200);
  });
});

describe("billForPeriods", () => {
  it("prices a mix of old and new months correctly", () => {
    const bill = billForPeriods(settings, 0, [month(2024, 11), month(2025, 2)]);
    expect(bill.maintenanceTotal).toBe(2200);
    expect(bill.parkingTotal).toBe(0);
    expect(bill.total).toBe(2200);
  });

  it("adds parking per month for extra vehicles", () => {
    const bill = billForPeriods(settings, 2, [month(2026, 1), month(2026, 2)]);
    expect(bill.parking).toBe(1000);
    expect(bill.total).toBe((1200 + 1000) * 2);
    expect(bill.lines.map((line) => line.total)).toEqual([2200, 2200]);
  });

  it("keeps unpaid months at the old rate after an increase", () => {
    const bill = billForPeriods(settings, 0, [month(2026, 12), month(2027, 1), month(2027, 2)]);
    expect(bill.lines.map((line) => line.maintenance)).toEqual([1200, 1500, 1500]);
    expect(bill.total).toBe(4200);
  });
});
