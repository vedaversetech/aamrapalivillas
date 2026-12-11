import { describe, expect, it } from "vitest";
import { receiptNumber, receiptSignature, receiptSignatureValid } from "@/lib/server/receipt-code";

const id = "c6978c9f-e843-4d27-b741-2067265bd5fc";

describe("receiptSignature", () => {
  it("is stable for the same receipt", () => {
    expect(receiptSignature(id)).toBe(receiptSignature(id));
    expect(receiptSignature(id)).toHaveLength(16);
  });

  it("differs between receipts", () => {
    expect(receiptSignature(id)).not.toBe(receiptSignature("00000000-0000-4000-8000-000000000000"));
  });

  it("accepts its own signature and rejects anything else", () => {
    expect(receiptSignatureValid(id, receiptSignature(id))).toBe(true);
    expect(receiptSignatureValid(id, "AAAAAAAAAAAAAAAA")).toBe(false);
    expect(receiptSignatureValid(id, "")).toBe(false);
    expect(receiptSignatureValid(id, null)).toBe(false);
  });
});

describe("receiptNumber", () => {
  it("prints ten upper-case characters taken from the id", () => {
    expect(receiptNumber(id)).toBe("67265BD5FC");
    expect(receiptNumber(id)).not.toContain("-");
  });
});
