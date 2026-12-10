import { describe, expect, it } from "vitest";
import { settingsSchema } from "@/lib/validation";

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
