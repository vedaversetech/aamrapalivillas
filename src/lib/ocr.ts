"use client";

/**
 * Best-effort transaction-ID extraction from a payment screenshot.
 * Tesseract is loaded from a CDN only when the owner uploads a proof — it never
 * blocks the form and any failure falls back to manual entry.
 */

type TesseractModule = {
  recognize: (image: string, lang: string, options?: Record<string, unknown>) => Promise<{ data: { text: string } }>;
};

let loader: Promise<TesseractModule | null> | null = null;

function loadTesseract(): Promise<TesseractModule | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  const existing = (window as unknown as { Tesseract?: TesseractModule }).Tesseract;
  if (existing) return Promise.resolve(existing);
  if (loader) return loader;
  loader = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
    script.async = true;
    script.onload = () => resolve((window as unknown as { Tesseract?: TesseractModule }).Tesseract ?? null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
  return loader;
}

const LABELS = /(utr|rrn|ref(?:erence)?\s*(?:no|id)?|transaction\s*(?:id|no)?|txn\s*(?:id|no)?|upi\s*(?:ref|txn)?)/i;

export function extractTransactionId(text: string): string | null {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

  for (let i = 0; i < lines.length; i++) {
    if (!LABELS.test(lines[i])) continue;
    const sameLine = lines[i].replace(LABELS, " ").match(/[A-Z0-9]{8,24}/gi);
    if (sameLine?.length) {
      const candidate = sameLine.find((value) => /\d/.test(value) && value.replace(/\D/g, "").length >= 6);
      if (candidate) return candidate.toUpperCase();
    }
    const nextLine = lines[i + 1]?.match(/[A-Z0-9]{8,24}/gi);
    const candidate = nextLine?.find((value) => /\d/.test(value) && value.replace(/\D/g, "").length >= 6);
    if (candidate) return candidate.toUpperCase();
  }

  const globalDigits = text.match(/\b\d{12}\b/g);
  if (globalDigits?.length) return globalDigits[0];

  const numeric = text.match(/\b\d{9,18}\b/g);
  return numeric?.[0] ?? null;
}

export async function detectTransactionId(image: File | string): Promise<string | null> {
  const tesseract = await loadTesseract();
  if (!tesseract) return null;
  const source = typeof image === "string" ? image : URL.createObjectURL(image);
  try {
    const result = await tesseract.recognize(source, "eng", { tessedit_char_whitelist: "" });
    return extractTransactionId(result.data.text);
  } catch {
    return null;
  } finally {
    if (typeof image !== "string") URL.revokeObjectURL(source);
  }
}
