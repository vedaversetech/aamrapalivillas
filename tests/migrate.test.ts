import { describe, expect, it } from "vitest";
import { dedupeRows, parseCsv, parseSheetExport } from "@/lib/migrate";
import type { Payment } from "@/lib/types";

const villaList = ["17", "25", "42/1"];

const csv = `Timestamp,Villa No.,Villa Owner,Email,Paid for Month,Paid for Year,Paid Amount,Payment Date,Payment Mode,Transaction ID,Payment Proof
2026-12-08 14:26:45,17,Mr. Prajesh Patel,prajeshgpatel@gmail.com,Dec,2026,1200,2026-12-08,UPI,320949771594.0,Click Here
2026-12-08 13:06:03,51,Mr. Shridevsinh Jadeja,jadeja@example.com,"Jan, Feb",2026,"1200, 100",2026-12-08,IMPS,67050976957.0,
2026-12-08 12:00:00,99,Mr. Ghost,ghost@example.com,Mar,2026,1200,2026-12-08,UPI,111222333444,
2026-12-08 11:00:00,17,Mr. Prajesh Patel,prajeshgpatel@gmail.com,Nov,2026,,2026-12-08,UPI,555666777888,`;

describe("parseCsv", () => {
  it("handles quoted cells and embedded commas", () => {
    const rows = parseCsv(csv);
    expect(rows).toHaveLength(5);
    expect(rows[2][4]).toBe("Jan, Feb");
    expect(rows[2][6]).toBe("1200, 100");
  });
});

describe("parseSheetExport", () => {
  const rows = parseSheetExport(csv, villaList);

  it("normalises villas, trailing .0 ids and multi-month rows", () => {
    expect(rows[0].villa).toBe("17");
    expect(rows[0].tid).toBe("320949771594");
    expect(rows[1].villa).toBe("42/1");
    expect(rows[1].periods).toHaveLength(2);
    expect(rows[1].amount).toBe(1300);
  });

  it("flags villas missing from the master list but fixes hard errors", () => {
    expect(rows[2].problem).toContain("not in master list");
    expect(rows[3].problem).toContain("amount missing");
  });
});

describe("dedupeRows", () => {
  const rows = parseSheetExport(csv, villaList);
  const existing: Payment[] = [
    {
      id: "p1",
      villa: "17",
      ownerName: "Mr. Prajesh Patel",
      email: "prajeshgpatel@gmail.com",
      kind: "maintenance",
      periods: [{ year: 2026, month: 12 }],
      amount: 1200,
      paidOn: "2026-11-05",
      mode: "UPI",
      tid: "999999999999",
      status: "verified",
      source: "migration",
      createdAt: "2026-11-05T10:00:00.000Z",
    },
  ];

  it("skips duplicate periods and drops unusable rows", () => {
    const result = dedupeRows(rows, existing);
    expect(result.invalid).toHaveLength(1);
    expect(result.duplicates).toHaveLength(1);
    expect(result.duplicates.map((d) => d.reason)).toContain("already recorded for 2026-12");
    expect(result.ready.map((r) => r.tid)).toEqual(["67050976957", "111222333444"]);
    expect(result.ready.at(-1)?.problem).toContain("not in master list");
  });

  it("flags rows that are only partly on record so no month is lost", () => {
    const partial = dedupeRows(
      parseSheetExport(
        `Villa No,Villa Owner,Paid for Month,Paid for Year,Paid Amount,Payment Date,Payment Mode,Transaction ID
99,Ms. Partial,"Sep, Oct",2026,2400,2026-10-05,NEFT,ABCD1234EFGH`,
        ["99"],
      ),
      [
        {
          ...existing[0],
          villa: "99",
          tid: "ZZZ000",
          periods: [{ year: 2026, month: 9 }],
        },
      ],
    );
    expect(partial.ready).toHaveLength(0);
    expect(partial.duplicates[0].reason).toBe(
      "partly already recorded (2026-09) — split this row and import the missing months",
    );
  });

  it("is idempotent when re-run against its own output", () => {
    const first = dedupeRows(rows, existing);
    const imported: Payment[] = first.ready.map((row, index) => ({
      id: `new-${index}`,
      villa: row.villa,
      ownerName: row.ownerName,
      email: row.email,
      kind: "maintenance",
      periods: row.periods,
      amount: row.amount,
      paidOn: row.paidOn,
      mode: row.mode,
      tid: row.tid,
      status: "verified",
      source: "migration",
      createdAt: "2026-12-09T00:00:00.000Z",
    }));
    const second = dedupeRows(rows, [...existing, ...imported]);
    expect(second.ready).toHaveLength(0);
  });
});
