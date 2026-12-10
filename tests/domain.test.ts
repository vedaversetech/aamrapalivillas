import { describe, expect, it } from "vitest";
import { stateIndex, summarize, yearGrid } from "@/lib/domain";
import type { Payment } from "@/lib/types";

function payment(partial: Partial<Payment>): Payment {
  return {
    id: Math.random().toString(36),
    villa: "17",
    ownerName: "Owner",
    email: "owner@example.com",
    kind: "maintenance",
    periods: [],
    amount: 1200,
    paidOn: "2026-01-05",
    mode: "UPI",
    tid: "123456789012",
    status: "verified",
    source: "migration",
    createdAt: "2026-01-05T00:00:00.000Z",
    ...partial,
  };
}

describe("stateIndex", () => {
  it("prefers a verified month over an in-review duplicate", () => {
    const index = stateIndex([
      payment({ periods: [{ year: 2026, month: 1 }], status: "pending" }),
      payment({ periods: [{ year: 2026, month: 1 }], status: "verified" }),
    ]);
    expect(index.get("2026-01")).toBe("paid");
  });

  it("ignores rejected entries", () => {
    const index = stateIndex([payment({ periods: [{ year: 2026, month: 2 }], status: "rejected" })]);
    expect(index.has("2026-02")).toBe(false);
  });
});

describe("summarize", () => {
  it("counts due months from the start year to the current period", () => {
    const summary = summarize(
      [
        payment({ periods: [{ year: 2026, month: 1 }] }),
        payment({ periods: [{ year: 2026, month: 2 }], status: "pending" }),
      ],
      { monthlyAmount: 1200, fromPeriod: { year: 2026, month: 1 }, toPeriod: { year: 2026, month: 3 } },
    );
    expect(summary.paidCount).toBe(1);
    expect(summary.reviewCount).toBe(1);
    expect(summary.dueCount).toBe(1);
    expect(summary.dueAmount).toBe(1200);
  });
});

describe("yearGrid", () => {
  it("marks past unpaid months as due and future months as upcoming", () => {
    const cells = yearGrid([], 2026, {
      monthlyAmount: 1200,
      current: { year: 2026, month: 6 },
    });
    expect(cells[0].state).toBe("due");
    expect(cells[5].state).toBe("due");
    expect(cells[11].state).toBe("upcoming");
  });
});
