import type { PaymentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const META: Record<PaymentStatus, { label: string; className: string; note: string }> = {
  verified: { label: "PAID", className: "text-[var(--brand)]", note: "Verified" },
  pending: { label: "IN REVIEW", className: "text-[var(--warn)]", note: "Pending" },
  rejected: { label: "CANCELLED", className: "text-[var(--danger)]", note: "Rejected" },
};

/**
 * Rubber stamp printed across the receipt: a crossed box with the word on top,
 * the way a bank or society office stamps a paid voucher. Inline SVG so it
 * keeps its shape at any size and stays sharp when printed.
 */
export function PaidStamp({
  status,
  className,
  width = 158,
}: {
  status: PaymentStatus;
  className?: string;
  width?: number;
}) {
  const meta = META[status];
  const paper = "var(--receipt)";

  return (
    <div className={cn("select-none", className)} style={{ width }} aria-hidden>
      <svg viewBox="0 0 160 62" className={cn("block h-auto w-full", meta.className)} role="img">
        <title>{`${meta.label} — ${meta.note}`}</title>
        <g fill="none" stroke="currentColor" strokeLinecap="round">
          <rect x="1.6" y="1.6" width="156.8" height="58.8" rx="7" strokeWidth="3" opacity="0.92" />
          <rect x="6.4" y="6.4" width="147.2" height="49.2" rx="4" strokeWidth="1.1" opacity="0.75" />
          <path d="M8.5 8.5 L151.5 53.5 M151.5 8.5 L8.5 53.5" strokeWidth="1.6" opacity="0.5" />
        </g>
        <text
          x="80"
          y="39"
          textAnchor="middle"
          fontSize={status === "verified" ? 24 : 18}
          fontWeight="800"
          letterSpacing={status === "verified" ? 4 : 1.6}
          fill="currentColor"
          stroke={paper}
          strokeWidth="5"
          paintOrder="stroke"
          style={{ fontFamily: "var(--font-mono-var), monospace" }}
        >
          {meta.label}
        </text>
      </svg>
    </div>
  );
}
