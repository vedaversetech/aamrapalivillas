import { describe, expect, it } from "vitest";
import { settingsSchema } from "@/lib/validation";
import { LEDGER_START_YEAR, defaultPaymentYears } from "@/lib/config";

const base = {
  monthlyAmount: 1200,
  upiId: "9876543210@ybl",
  upiName: "Aamrapali Resi-Com",
  dueWindowFrom: 1,
  dueWindowTo: 10,
  supportEmail: "pshreyash50@gmail.com",
  reminderEmails: true,
};

describe("settingsSchema", () => {
  it("accepts a realistic UPI handle and email", () => {
    expect(settingsSchema.safeParse(base).success).toBe(true);
    expect(settingsSchema.safeParse({ ...base, upiId: "society@okhdfcbank" }).success).toBe(true);
  });

  it("rejects a UPI ID the UPI apps would refuse", () => {
    for (const upiId of ["abc", "society@", "@ybl", "society ybl@okaxis"]) {
      const result = settingsSchema.safeParse({ ...base, upiId });
      expect(result.success, upiId).toBe(false);
    }
  });

  it("rejects an invalid support email", () => {
    const result = settingsSchema.safeParse({ ...base, supportEmail: "abc" });
    expect(result.success).toBe(false);
  });
});

describe("payment years", () => {
  it("opens the ledger years plus the coming year by default", () => {
    const years = defaultPaymentYears(new Date("2026-12-10T00:00:00Z"));
    expect(years[0]).toBe(LEDGER_START_YEAR);
    expect(years.at(-1)).toBe(2027);
    expect(years).toContain(2026);
  });

  it("refuses an empty year list in settings", () => {
    expect(settingsSchema.safeParse({ ...base, paymentYears: [] }).success).toBe(false);
  });

  it("accepts an explicit year list", () => {
    const parsed = settingsSchema.safeParse({ ...base, paymentYears: [2024, 2025, 2026, 2027] });
    expect(parsed.success).toBe(true);
  });
});
