"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/**
 * QR for the public verification page. Rendered as an SVG string on the client
 * so it stays sharp on paper, and only after mount so the receipt page still
 * server-renders instantly on a phone.
 */
export function ReceiptQr({ value, size = 104 }: { value: string; size?: number }) {
  const [svg, setSvg] = useState("");

  useEffect(() => {
    let alive = true;
    QRCode.toString(value, {
      type: "svg",
      margin: 0,
      errorCorrectionLevel: "M",
      color: { dark: "#000000ff", light: "#00000000" },
    })
      .then((markup) => {
        if (alive) setSvg(markup);
      })
      .catch(() => setSvg(""));
    return () => {
      alive = false;
    };
  }, [value]);

  return (
    <div
      className="shrink-0 text-[#111] [&>svg]:block [&>svg]:size-full"
      style={{ width: size, height: size }}
      aria-label="Scan to verify this receipt"
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    >
      {svg ? undefined : <div className="size-full animate-pulse rounded bg-[var(--surface-3)]" />}
    </div>
  );
}
