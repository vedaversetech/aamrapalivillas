"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, BadgeCheck, Clock3, Printer, XCircle } from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { Badge, Button } from "@/components/ui/primitives";
import { Barcode } from "@/components/auth/receipt-paper";
import { Logo } from "@/components/brand/logo";
import { formatDate, inr, paymentCode, periodLabel } from "@/lib/format";
import { amountInWords } from "@/lib/words";
import { SOCIETY } from "@/lib/config";

export default function ReceiptPage() {
  const { id } = useParams<{ id: string }>();
  const { payments, loading, settings } = useData();
  const payment = payments.find((p) => p.id === id);

  if (loading) return <div className="mx-auto h-96 max-w-2xl animate-pulse rounded-2xl bg-[var(--surface-3)]" />;

  if (!payment) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <p className="text-[15px] font-semibold text-[var(--ink)]">Receipt not found</p>
        <p className="mt-1 text-[13px] text-[var(--muted)]">It may have been removed by the society office.</p>
        <Link href="/payments" className="mt-4 inline-block">
          <Button variant="secondary">Back to payments</Button>
        </Link>
      </div>
    );
  }

  const statusMeta = {
    verified: { icon: BadgeCheck, label: "VERIFIED", color: "var(--brand)" },
    pending: { icon: Clock3, label: "IN REVIEW", color: "var(--warn)" },
    rejected: { icon: XCircle, label: "REJECTED", color: "var(--danger)" },
  }[payment.status];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="no-print flex items-center justify-between">
        <Link href="/payments" className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--muted)] hover:text-[var(--ink)]">
          <ArrowLeft className="size-4" /> Back
        </Link>
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="size-4" /> Print / Save PDF
        </Button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--receipt)] shadow-[var(--shadow-card)]">
        <div className="border-b border-dashed border-[var(--border-strong)] p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Logo className="h-[46px] w-[134px]" priority />
              <p className="mt-1.5 max-w-[40ch] font-mono text-[9px] uppercase leading-relaxed tracking-[0.14em] text-[var(--muted)]">
                {SOCIETY.legalName}
              </p>
              <h1 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">
                Maintenance receipt
              </h1>
              <p className="mt-1 text-[12px] text-[var(--muted)]">
                Receipt no. <span className="font-mono text-[var(--ink)]">{payment.id.slice(-10).toUpperCase()}</span>
              </p>
            </div>
            <div
              className="stamp rounded-lg px-3 py-1.5 text-[11px] font-bold"
              style={{ borderColor: statusMeta.color, color: statusMeta.color }}
            >
              {statusMeta.label}
            </div>
          </div>
        </div>

        <div className="grid gap-6 p-6 sm:grid-cols-2">
          <div>
            <p className="text-[10.5px] uppercase tracking-[0.14em] text-[var(--muted)]">Received from</p>
            <p className="mt-1 text-[14px] font-semibold text-[var(--ink)]">{payment.ownerName}</p>
            <p className="text-[12.5px] text-[var(--muted)]">Villa {payment.villa}</p>
            <p className="text-[12.5px] text-[var(--muted)]">{payment.email}</p>
          </div>
          <div className="sm:text-right">
            <p className="text-[10.5px] uppercase tracking-[0.14em] text-[var(--muted)]">Payment date</p>
            <p className="mt-1 text-[14px] font-semibold text-[var(--ink)]">{formatDate(payment.paidOn)}</p>
            <p className="text-[12.5px] text-[var(--muted)]">Mode: {payment.mode}</p>
            <p className="font-mono text-[12px] text-[var(--muted)]">UTR {payment.tid || "—"}</p>
            {payment.kind === "maintenance" && payment.periods.length > 0 && (
              <p className="mt-1 font-mono text-[12px] font-semibold text-[var(--ink)]">
                Ref {paymentCode(payment.villa, payment.periods, settings.referencePrefix ?? "T")}
              </p>
            )}
          </div>
        </div>

        <div className="px-6">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-y border-dashed border-[var(--border-strong)] text-[10.5px] uppercase tracking-[0.1em] text-[var(--muted)]">
                <th className="py-2 font-medium">Description</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-[var(--border)]/60">
                <td className="py-2.5 text-[var(--ink)]">
                  {payment.kind === "drive"
                    ? "Society drive contribution"
                    : `Monthly maintenance · ${payment.periods.map((p) => periodLabel(p)).join(", ")}`}
                </td>
                <td className="py-2.5 text-right font-mono text-[var(--ink)]">{inr(payment.amount)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="p-6">
          <div className="flex items-end justify-between">
            <div className="max-w-[60%]">
              <p className="text-[10.5px] uppercase tracking-[0.12em] text-[var(--muted)]">In words</p>
              <p className="mt-0.5 text-[12px] italic text-[var(--ink-soft)]">{amountInWords(payment.amount)}</p>
            </div>
            <div className="text-right">
              <p className="text-[10.5px] uppercase tracking-[0.12em] text-[var(--muted)]">Total paid</p>
              <p className="font-mono text-[26px] font-bold leading-none text-[var(--ink)]">{inr(payment.amount)}</p>
            </div>
          </div>

          {payment.note && (
            <p className="mt-4 rounded-lg bg-[var(--surface-2)] px-3 py-2 text-[12px] text-[var(--muted)]">
              Note: {payment.note}
            </p>
          )}

          <div className="mt-6 flex items-end justify-between gap-4 border-t border-dashed border-[var(--border-strong)] pt-4">
            <div>
              <p className="text-[10.5px] uppercase tracking-[0.12em] text-[var(--muted)]">
                {payment.status === "verified" ? "Verified by" : "Submitted to"}
              </p>
              <p className="text-[12.5px] font-medium text-[var(--ink)]">
                {payment.reviewedBy ?? "Aamrapali society office"}
              </p>
              {payment.reviewedAt && (
                <p className="text-[11px] text-[var(--muted)]">{formatDate(payment.reviewedAt, "full")}</p>
              )}
            </div>
            <Barcode className="opacity-60" />
          </div>

          <p className="mt-4 text-center text-[10.5px] leading-relaxed text-[var(--muted)]">
            This is a computer-generated receipt. Proof of payment is archived against the record id
            <span className="font-mono"> {payment.id}</span>.
          </p>
          <p className="mt-1.5 text-center text-[10px] leading-relaxed text-[var(--muted)]">
            {SOCIETY.legalName} · {SOCIETY.domain}
          </p>
        </div>
      </div>

      <div className="no-print flex justify-center">
        <Badge tone={payment.status === "verified" ? "success" : payment.status === "pending" ? "warn" : "danger"}>
          {payment.status === "verified"
            ? "Verified — counts towards paid months"
            : payment.status === "pending"
              ? "Awaiting office verification"
              : "Rejected — please re-submit with correct details"}
        </Badge>
      </div>
    </div>
  );
}
