import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { PaidStamp } from "@/components/app/paid-stamp";
import { ReceiptQr } from "@/components/app/receipt-qr";
import { TearEdge } from "@/components/app/tear-edge";
import { SOCIETY } from "@/lib/config";
import { formatDate, inr, paymentCode, periodsLabel } from "@/lib/format";
import { amountInWords } from "@/lib/words";
import type { Payment, SocietySettings } from "@/lib/types";
import { cn } from "@/lib/utils";

function Dashes({ double = false }: { double?: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        "my-3 border-t border-dashed border-[var(--border-strong)]",
        double && "border-double border-t-[3px]",
      )}
    />
  );
}

function Row({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline gap-1.5 text-[11.5px]">
      <span className="uppercase tracking-[0.12em] text-[var(--muted)]">{label}</span>
      <span className="dotted-leader" aria-hidden />
      <span className={cn("text-right font-medium text-[var(--ink)]", mono && "font-mono")}>{value}</span>
    </div>
  );
}

/**
 * The printed voucher. Deliberately shaped like a thermal-printer receipt —
 * serrated edges, monospace type and dashed rules — with a rubber PAID stamp
 * and a QR that opens the public verification page.
 */
export function ThermalReceipt({
  payment,
  settings,
  verifyUrl,
  className,
}: {
  payment: Payment;
  settings: SocietySettings;
  verifyUrl: string;
  className?: string;
}) {
  const reference =
    payment.kind === "maintenance" && payment.periods.length
      ? paymentCode(payment.villa, payment.periods, settings.referencePrefix ?? "T")
      : "—";
  const description =
    payment.kind === "drive" ? "Society drive contribution" : `Monthly maintenance · ${periodsLabel(payment.periods)}`;
  const settled = payment.status === "verified";

  return (
    <div className={cn("relative mx-auto w-full max-w-[430px]", className)}>
      <div className="relative overflow-hidden bg-[var(--receipt)] shadow-[0_18px_50px_-18px_rgba(0,0,0,0.35)]">
        <TearEdge side="top" className="top-0" />
        <TearEdge side="bottom" className="bottom-0" />
        <div className="grain pointer-events-none absolute inset-0 opacity-50" aria-hidden />

        <div className="relative px-6 pb-10 pt-9">
          <div className="flex flex-col items-center text-center">
            <Logo className="h-[46px] w-[134px]" priority />
            <p className="mt-2 max-w-[34ch] font-mono text-[8.5px] uppercase leading-[1.7] tracking-[0.16em] text-[var(--muted)]">
              {SOCIETY.legalName}
            </p>
            <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.16em] text-[var(--muted)]">
              {SOCIETY.domain} · est. 2023
            </p>
          </div>

          <Dashes double />

          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-mono text-[15px] font-bold uppercase tracking-[0.2em] text-[var(--ink)]">
                {payment.kind === "drive" ? "Contribution" : "Maintenance"} receipt
              </h1>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--muted)]">
                No. <span className="text-[var(--ink)]">{String(payment.id).replace(/-/g, "").slice(-10).toUpperCase()}</span>
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--muted)]">Villa</p>
              <p className="font-mono text-[18px] font-bold leading-none text-[var(--ink)]">{payment.villa}</p>
            </div>
          </div>

          <Dashes />

          <div className="space-y-1">
            <Row label="Date" value={formatDate(payment.paidOn)} mono />
            <Row label="Mode" value={payment.mode} mono />
            <Row label="UTR / Txn" value={payment.tid || "—"} mono />
            <Row label="Ref" value={reference} mono />
            {payment.reviewedAt && <Row label="Verified" value={formatDate(payment.reviewedAt, "full")} mono />}
          </div>

          <Dashes double />

          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--muted)]">Received from</p>
            <p className="mt-1 text-[14px] font-semibold leading-snug text-[var(--ink)]">{payment.ownerName}</p>
            <p className="mt-0.5 font-mono text-[10.5px] text-[var(--muted)]">
              Villa {payment.villa} · {payment.email}
            </p>
          </div>

          <Dashes />

          <div className="flex items-baseline justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--muted)]">
            <span>Description</span>
            <span>Amount</span>
          </div>
          <div className="mt-1.5 flex items-start justify-between gap-3">
            <p className="text-[12.5px] leading-snug text-[var(--ink)]">{description}</p>
            <p className="tabular shrink-0 font-mono text-[12.5px] font-semibold text-[var(--ink)]">{inr(payment.amount)}</p>
          </div>

          <Dashes double />

          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--muted)]">In words</p>
              <p className="mt-0.5 text-[11px] italic leading-snug text-[var(--ink-soft)]">{amountInWords(payment.amount)}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--muted)]">Total paid</p>
              <p className="tabular font-mono text-[26px] font-bold leading-none text-[var(--ink)]">{inr(payment.amount)}</p>
            </div>
          </div>

          <div className="mt-4 flex justify-center">
            <PaidStamp status={payment.status} className="-rotate-[7deg] opacity-90" />
          </div>

          {payment.note && (
            <p className="mt-3 border-l-2 border-[var(--border-strong)] pl-2 text-[10.5px] leading-relaxed text-[var(--muted)]">
              Note: {payment.note}
            </p>
          )}

          <Dashes double />

          {verifyUrl && (
          <div className="flex items-center gap-3">
            <div className="rounded-md bg-white p-1 ring-1 ring-black/10">
              <ReceiptQr value={verifyUrl} size={92} />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[var(--ink)]">
                Scan to verify
              </p>
              <p className="mt-1 text-[10.5px] leading-snug text-[var(--muted)]">
                Opens the society&apos;s public check page — anyone can confirm this receipt is genuine.
              </p>
              <Link
                href={verifyUrl}
                className="mt-1.5 block break-all font-mono text-[9.5px] text-[var(--brand)] underline-offset-2 hover:underline"
              >
                {verifyUrl.replace(/^https?:\/\//, "")}
              </Link>
            </div>
          </div>
          )}

          <Dashes />

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-[var(--muted)]">
                {settled ? "Verified by" : "Submitted to"}
              </p>
              <p className="text-[11px] font-medium text-[var(--ink)]">{payment.reviewedBy ?? "Aamrapali society office"}</p>
            </div>
            <div className="flex h-8 items-end gap-[1.5px] opacity-70" aria-hidden>
              {[2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 1, 2, 3, 1, 2, 4, 1, 3, 1, 2, 2, 1].map((w, i) => (
                <span key={i} className="h-full bg-[var(--ink)]" style={{ width: `${w}px`, opacity: i % 3 === 0 ? 0.9 : 0.6 }} />
              ))}
            </div>
          </div>

          <p className="mt-3 text-center font-mono text-[9px] uppercase tracking-[0.22em] text-[var(--muted)]">
            Thank you
          </p>
          <p className="mt-2 text-center text-[9px] leading-relaxed text-[var(--muted)]">
            Computer-generated receipt · no signature required. Payment proof is archived against{" "}
            <span className="font-mono">{payment.id}</span>.
          </p>
          <p className="mt-1 text-center text-[9px] leading-relaxed text-[var(--muted)]">
            {SOCIETY.legalName} · {SOCIETY.supportEmail}
          </p>
        </div>
      </div>
    </div>
  );
}
