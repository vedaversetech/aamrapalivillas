import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/crypto";

describe("secret encryption", () => {
  it("round-trips a Razorpay key secret", () => {
    const secret = "rzpTestSecret9f8a7b6c5d4e3f2a1b";
    const stored = encryptSecret(secret);
    expect(stored).not.toContain(secret);
    expect(stored.startsWith("v1:")).toBe(true);
    expect(decryptSecret(stored)).toBe(secret);
  });

  it("never produces the same ciphertext twice", () => {
    const a = encryptSecret("same-value");
    const b = encryptSecret("same-value");
    expect(a).not.toBe(b);
    expect(decryptSecret(a)).toBe("same-value");
    expect(decryptSecret(b)).toBe("same-value");
  });

  it("treats tampered or empty values as unreadable instead of throwing", () => {
    const stored = encryptSecret("webhook-secret");
    const [version, iv, tag, data] = stored.split(":");
    expect(decryptSecret(`${version}:${iv}:${tag}:${"A".repeat(data.length)}`)).toBe("");
    expect(decryptSecret("")).toBe("");
    expect(decryptSecret("not-a-real-value")).toBe("");
  });
});

describe("maskSecret", () => {
  it("keeps a recognisable head and tail only", () => {
    expect(maskSecret("rzp_live_9Xk2LmNoPqRsT4fA31")).toBe("rzp_live••••••••••••fA31");
    expect(maskSecret("short")).toBe("•••••");
    expect(maskSecret("")).toBe("");
  });
});
