"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpRight,
  Download,
  FileImage,
  Filter,
  Printer,
  ReceiptText,
  Search,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { StatusBadge } from "@/components/app/status-badge";
import { PaymentRow } from "@/components/app/payment-row";
import {
  Button,
  Card,
  Divider,
  EmptyState,
  Field,
  Input,
  Skeleton,
} from "@/components/ui/primitives";
import { NativeSelect, Sheet } from "@/components/ui/overlays";
import { formatDate, inr, periodsLabel } from "@/lib/format";
import type { Payment } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function PaymentsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <PaymentsInner />
    </Suspense>
  );
}

function PaymentsInner() {
  const { user } = useAuth();
  const { myPayments, loading } = useData();
  const params = useSearchParams();
  const [year, setYear] = useState("all");
  const [status, setStatus] = useState("all");
  const [kind, setKind] = useState("all");
  const [search, setSearch] = useState("");
  const [active, setActive] = useState<Payment | null>(() => {
    const focus = params.get("focus");
    return focus ? (myPayments.find((p) => p.id === focus) ?? null) : null;
  });

  const years = useMemo(
    () => [...new Set(myPayments.map((p) => new Date(p.paidOn).getFullYear()))].sort((a, b) => b - a),
    [myPayments],
  );

  const filtered = useMemo(() => {
    return myPayments.filter((payment) => {
      if (year !== "all" && new Date(payment.paidOn).getFullYear() !== Number(year)) return false;
      if (status !== "all" && payment.status !== status) return false;
      if (kind !== "all" && payment.kind !== kind) return false;
      if (search) {
        const needle = search.toLowerCase();
        if (
          !payment.tid.toLowerCase().includes(needle) &&
          !periodsLabel(payment.periods).toLowerCase().includes(needle)
        )
          return false;
      }
      return true;
    });
  }, [myPayments, year, status, kind, search]);

  const totals = useMemo(() => {
    const verified = myPayments.filter((p) => p.status === "verified");
    return {
      verified: verified.reduce((sum, p) => sum + p.amount, 0),
      pending: myPayments.filter((p) => p.status === "pending").reduce((sum, p) => sum + p.amount, 0),
      count: verified.length,
    };
  }, [myPayments]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-40" />
        <div className="grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Villa {user?.villa}</p>
        <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Payment history</h2>
        <p className="mt-1 text-[13px] text-[var(--muted)]">
          Every entry, receipt and proof since the society went digital.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-[11.5px] uppercase tracking-[0.1em] text-[var(--muted)]">Verified</p>
          <p className="mt-1 font-mono text-[22px] font-bold text-[var(--ink)]">{inr(totals.verified)}</p>
          <p className="text-[11.5px] text-[var(--muted)]">{totals.count} receipts</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11.5px] uppercase tracking-[0.1em] text-[var(--muted)]">In review</p>
          <p className="mt-1 font-mono text-[22px] font-bold text-[var(--warn)]">{inr(totals.pending)}</p>
          <p className="text-[11.5px] text-[var(--muted)]">awaiting office verification</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11.5px] uppercase tracking-[0.1em] text-[var(--muted)]">Entries</p>
          <p className="mt-1 font-mono text-[22px] font-bold text-[var(--ink)]">{myPayments.length}</p>
          <p className="text-[11.5px] text-[var(--muted)]">including drive contributions</p>
        </Card>
      </div>

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search transaction ID or month"
              className="h-10 pl-9"
            />
          </div>
          <NativeSelect value={year} onChange={(e) => setYear(e.target.value)} className="h-10 w-auto min-w-[104px]">
            <option value="all">All years</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={kind} onChange={(e) => setKind(e.target.value)} className="h-10 w-auto min-w-[120px]">
            <option value="all">All types</option>
            <option value="maintenance">Maintenance</option>
            <option value="drive">Drive</option>
          </NativeSelect>
          <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-auto min-w-[120px]">
            <option value="all">All status</option>
            <option value="verified">Verified</option>
            <option value="pending">In review</option>
            <option value="rejected">Rejected</option>
          </NativeSelect>
          {(year !== "all" || status !== "all" || kind !== "all" || search) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setYear("all");
                setStatus("all");
                setKind("all");
                setSearch("");
              }}
            >
              <XCircle className="size-3.5" /> Reset
            </Button>
          )}
          <span className="ml-auto hidden items-center gap-1 text-[11.5px] text-[var(--muted)] sm:flex">
            <Filter className="size-3" /> {filtered.length} records
          </span>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<ReceiptText className="size-6" />}
              title="No payments match this filter"
              description="Try a different year or clear the filters."
              action={
                <Link href="/pay">
                  <Button size="sm">Record a payment</Button>
                </Link>
              }
            />
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[11px] uppercase tracking-[0.1em] text-[var(--muted)]">
                    <th className="px-4 py-3 font-medium">Period / Drive</th>
                    <th className="px-4 py-3 font-medium">Paid on</th>
                    <th className="px-4 py-3 font-medium">Mode</th>
                    <th className="px-4 py-3 font-medium">Transaction</th>
                    <th className="px-4 py-3 text-right font-medium">Amount</th>
                    <th className="px-4 py-3 text-right font-medium">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((payment) => (
                    <tr
                      key={payment.id}
                      className="cursor-pointer border-b border-[var(--border)]/70 text-[13px] transition hover:bg-[var(--surface-2)]"
                      onClick={() => setActive(payment)}
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-[var(--ink)]">
                          {payment.kind === "drive" ? "Drive contribution" : periodsLabel(payment.periods)}
                        </p>
                        <p className="text-[11.5px] text-[var(--muted)]">
                          {new Date(payment.paidOn).getFullYear()} · villa {payment.villa}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[var(--muted)]">{formatDate(payment.paidOn)}</td>
                      <td className="px-4 py-3 text-[var(--muted)]">{payment.mode}</td>
                      <td className="px-4 py-3 font-mono text-[12px] text-[var(--muted)]">{payment.tid || "—"}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-[var(--ink)]">
                        {inr(payment.amount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <StatusBadge status={payment.status} />
                      </td>
                      <td className="px-3 py-3 text-right">
                        <ArrowUpRight className="size-4 text-[var(--muted)]" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile list */}
            <div className="divide-y divide-[var(--border)] md:hidden">
              {filtered.map((payment) => (
                <PaymentRow key={payment.id} payment={payment} onClick={() => setActive(payment)} />
              ))}
            </div>
          </>
        )}
      </Card>

      <Sheet
        open={!!active}
        onOpenChange={(open) => !open && setActive(null)}
        title={active ? (active.kind === "drive" ? "Drive contribution" : "Maintenance receipt") : ""}
        description={active ? periodsLabel(active.periods) : undefined}
      >
        {active && (
          <div className="space-y-4">
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--receipt)] p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--muted)]">Amount</p>
                  <p className="mt-1 font-mono text-[28px] font-bold leading-none text-[var(--ink)]">
                    {inr(active.amount)}
                  </p>
                </div>
                <StatusBadge status={active.status} />
              </div>
              <Divider className="my-3 border-dashed" />
              <dl className="space-y-2 text-[12.5px]">
                <Detail label="Villa" value={active.villa} mono />
                <Detail label="Owner" value={active.ownerName} />
                <Detail label="Period" value={periodsLabel(active.periods)} />
                <Detail label="Paid on" value={formatDate(active.paidOn)} />
                <Detail label="Mode" value={active.mode} />
                <Detail label="Transaction ID" value={active.tid || "—"} mono />
                <Detail label="Recorded" value={formatDate(active.createdAt, "full")} />
                {active.reviewedAt && <Detail label="Reviewed" value={`${formatDate(active.reviewedAt, "full")} · ${active.reviewedBy ?? ""}`} />}
                {active.note && <Detail label="Note" value={active.note} />}
              </dl>
            </div>

            {active.status === "rejected" && active.rejectReason && (
              <div className="rounded-xl bg-[var(--danger-soft)] p-3 text-[12.5px] text-[var(--danger)]">
                <p className="font-semibold">Rejected by the office</p>
                <p className="mt-0.5">{active.rejectReason}</p>
              </div>
            )}

            {active.proofUrl ? (
              <div>
                <Field label="Payment proof">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={active.proofUrl}
                    alt="Payment proof"
                    className="max-h-72 w-full rounded-xl border border-[var(--border)] object-contain bg-[var(--surface-2)]"
                  />
                </Field>
                <a href={active.proofUrl} download target="_blank" rel="noreferrer">
                  <Button variant="secondary" size="sm" full className="mt-2">
                    <Download className="size-3.5" /> Open proof
                  </Button>
                </a>
              </div>
            ) : (
              <p className="flex items-center gap-1.5 rounded-xl bg-[var(--surface-2)] px-3 py-2.5 text-[12px] text-[var(--muted)]">
                <FileImage className="size-4" /> No proof stored for this migrated record.
              </p>
            )}

            <div className="flex gap-2">
              <Link href={`/receipt/${active.id}`} target="_blank" className="flex-1">
                <Button variant="secondary" full>
                  <Printer className="size-4" /> Receipt
                </Button>
              </Link>
              <Button variant="soft" full onClick={() => setActive(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-[var(--muted)]">{label}</dt>
      <dd className={cn("text-right text-[var(--ink)]", mono && "font-mono text-[12px]")}>{value}</dd>
    </div>
  );
}
