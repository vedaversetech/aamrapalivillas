import { describe, expect, it } from "vitest";
import { paymentCode } from "@/lib/format";

const year = (y: number, months: number[]) => months.map((month) => ({ year: y, month }));

describe("paymentCode", () => {
  it("builds the single-month reference the office uses", () => {
    expect(paymentCode("25", year(2026, [12]))).toBe("T 25 D 2026");
  });

  it("runs the month initials together for a full year", () => {
    expect(paymentCode("25", year(2026, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toBe(
      "T 25 JFMAMJJASOND 2026",
    );
  });

  it("keeps order and skips the months that were not selected", () => {
    expect(paymentCode("25", year(2026, [12, 1, 3]))).toBe("T 25 JMD 2026");
  });

  it("separates multiple years", () => {
    const periods = [...year(2025, [12]), ...year(2026, [1])];
    expect(paymentCode("25", periods)).toBe("T 25 D 2025 J 2026");
  });

  it("keeps the split villa readable inside a UPI note", () => {
    expect(paymentCode("42/1", year(2026, [8]))).toBe("T 42-1 A 2026");
  });

  it("accepts a different prefix and copes with no months", () => {
    expect(paymentCode("25", year(2026, [12]), "D")).toBe("D 25 D 2026");
    expect(paymentCode("25", [])).toBe("T 25");
  });
});
