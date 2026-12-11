import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, CircleSlash, Clock3, LockKeyhole } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { TearEdge } from "@/components/app/tear-edge";
import { SOCIETY } from "@/lib/config";
import { formatDate, inr, periodsLabel } from "@/lib/format";
import { getPayment, getPaymentByCode, getSettings } from "@/lib/server/store";
import { receiptSignatureValid } from "@/lib/server/receipt-code";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Receipt verification · ${String(id).slice(-6).toUpperCase()}`,
    description: "Confirm that an Aamrapali maintenance receipt was issued by the society portal.",
    robots: { index: false, follow: false },
  };
}

/**
 * Public page behind the receipt QR. No sign-in is needed to confirm that a
 * paper receipt is genuine; the signature in the URL is what makes the answer
 * trustworthy, so an unsigned or tampered link confirms nothing.
 */
export default async function VerifyPage({ params, searchParams }: Params) {
  const { id } = await params;
  const { k } = await searchParams;
  // The QR prints the short receipt number; older links may carry the full id.
  const record = k ? ((await getPayment(id)) ?? (await getPaymentByCode(id))) : null;
  const signed = !!record && receiptSignatureValid(record.id, k);
  const payment = signed ? record : null;
  const settings = await getSettings();

  const state = !signed ? "unsigned" : !payment ? "missing" : payment.status;

  return (
    <div className="min-h-dvh bg-[var(--bg)] px-4 py-10">
      <div className="mx-auto w-full max-w-[430px]">
        <div className="mb-4 flex items-center justify-between">
          <Logo className="h-9 w-[108px]" priority />
          <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--muted)]">public check</span>
        </div>

        <div className="relative overflow-hidden bg-[var(--receipt)] px-6 pb-10 pt-9 shadow-[0_18px_50px_-18px_rgba(0,0,0,0.3)]">
          <TearEdge side="top" className="top-0" />
          <TearEdge side="bottom" className="bottom-0" />
          {state === "unsigned" || state === "missing" ? (
            <div className="text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-full bg-[var(--danger-soft)] text-[var(--danger)]">
                <CircleSlash className="size-7" />
              </span>
              <h1 className="mt-4 font-mono text-[15px] font-bold uppercase tracking-[0.16em] text-[var(--ink)]">
                Not a valid receipt
              </h1>
              <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--muted)]">
                {state === "missing"
                  ? "This receipt is no longer on record. It may have been cancelled by the society office."
                  : "This link does not carry the society's signature, so the receipt cannot be confirmed. Scan the QR printed on the original receipt, or ask the office."}
              </p>
            </div>
          ) : (
            <>
              <div className="text-center">
                <span
                  className={`mx-auto grid size-14 place-items-center rounded-full ${
                    state === "verified"
                      ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                      : state === "pending"
                        ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                        : "bg-[var(--danger-soft)] text-[var(--danger)]"
                  }`}
                >
                  {state === "verified" ? (
                    <BadgeCheck className="size-7" />
                  ) : state === "pending" ? (
                    <Clock3 className="size-7" />
                  ) : (
                    <CircleSlash className="size-7" />
                  )}
                </span>
                <h1 className="mt-3 font-mono text-[14px] font-bold uppercase tracking-[0.16em] text-[var(--ink)]">
                  {state === "verified"
                    ? "Receipt verified"
                    : state === "pending"
                      ? "Awaiting verification"
                      : "Receipt cancelled"}
                </h1>
                <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--muted)]">
                  {state === "verified"
                    ? "Issued by the society portal and signed with its key."
                    : state === "pending"
                      ? "Recorded, but the office has not confirmed the money yet."
                      : "The office rejected this entry — please contact them."}
                </p>
              </div>

              <div className="my-4 border-y border-dashed border-[var(--border-strong)] py-3 font-mono text-[11.5px]">
                <Line label="Receipt" value={payment!.id.replace(/-/g, "").slice(-10).toUpperCase()} />
                <Line label="Villa" value={payment!.villa} />
                <Line label="Owner" value={payment!.ownerName} />
                <Line label="Paid on" value={formatDate(payment!.paidOn)} />
                <Line label="Mode" value={payment!.mode} />
                <Line
                  label="For"
                  value={payment!.kind === "drive" ? "Society drive" : periodsLabel(payment!.periods)}
                />
              </div>

              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--muted)]">Amount</p>
                  <p className="tabular font-mono text-[24px] font-bold leading-none text-[var(--ink)]">
                    {inr(payment!.amount)}
                  </p>
                </div>
                <p className="max-w-[46%] text-right font-mono text-[9px] uppercase leading-relaxed tracking-[0.12em] text-[var(--muted)]">
                  {settings.societyName || SOCIETY.name}
                </p>
              </div>

              <div className="mt-5 rounded-lg bg-[var(--surface-2)] px-3 py-2.5">
                <p className="flex items-start gap-2 text-[11px] leading-relaxed text-[var(--muted)]">
                  <LockKeyhole className="mt-0.5 size-3.5 shrink-0" />
                  Only the villa owner can open the full receipt — sign in with the account linked to villa{" "}
                  {payment!.villa}.
                </p>
              </div>

              <Link
                href={`/receipt/${payment!.id}`}
                className="mt-3 block rounded-xl bg-[var(--brand)] px-4 py-3 text-center text-[13px] font-semibold text-white transition hover:brightness-110"
              >
                Open full receipt
              </Link>
            </>
          )}

          <p className="mt-5 text-center text-[9px] leading-relaxed text-[var(--muted)]">
            {SOCIETY.legalName}
            <br />
            {SOCIETY.domain} · {SOCIETY.supportEmail}
          </p>
        </div>
      </div>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="mt-1.5 flex justify-between gap-3 first:mt-0">
      <span className="uppercase tracking-[0.1em] text-[var(--muted)]">{label}</span>
      <span className="truncate text-right text-[var(--ink)]">{value}</span>
    </div>
  );
}
