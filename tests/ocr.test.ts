import { describe, expect, it } from "vitest";
import { extractTransactionId } from "@/lib/ocr";

const sample = `Payment Successful
Rs. 1,200
Paid to Aamrapali Resi-Com
UPI transaction ID
670573033071
08 Dec 2026, 11:25 am`;

describe("extractTransactionId", () => {
  it("reads the id from the label on the next line", () => {
    expect(extractTransactionId(sample)).toBe("670573033071");
  });

  it("reads an inline reference", () => {
    expect(extractTransactionId("UTR: Y2M1344915582511763456")).toBe("Y2M1344915582511763456");
  });

  it("falls back to a 12-digit number", () => {
    expect(extractTransactionId("Ref 913930713786 approved")).toBe("913930713786");
  });

  it("returns null when nothing resembles a transaction id", () => {
    expect(extractTransactionId("Thank you for your payment")).toBeNull();
  });
});
