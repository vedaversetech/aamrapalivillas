"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  CircleAlert,
  Flag,
  IndianRupee,
  ReceiptText,
  TrendingUp,
  Users,
} from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { StatCard } from "@/components/app/stat-card";
import { CollectionChart } from "@/components/app/collection-chart";
import { PaymentRow } from "@/components/app/payment-row";
import { Badge, Button, Card, CardHeader, EmptyState, Progress, Skeleton } from "@/components/ui/primitives";
import { inr, relativeTime } from "@/lib/format";
import { currentPeriod, lastMonthsSeries, villaRollups } from "@/lib/domain";
import { rateForMonth } from "@/lib/billing";
import villasData from "@/data/villas.json";
import { MONTHS } from "@/lib/config";

const seedVillas = villasData as { number: string; name: string }[];

export default function AdminOverviewPage() {
  const { loading, payments, settings, pendingQueue, reports, users, villas: dbVillas } = useData();
  const villas = dbVillas.length ? dbVillas : seedVillas;
  const period = currentPeriod();

  const rollups = useMemo(
    () => villaRollups(payments, villas, settings.monthlyAmount, undefined, (period) => rateForMonth(settings, period)),
    [payments, settings, villas],
  );

  const stats = useMemo(() => {
    const thisMonthPayments = payments.filter((p) => {
      if (p.status !== "verified") return false;
      const date = new Date(p.paidOn);
      return date.getFullYear() === period.year && date.getMonth() + 1 === period.month;
    });
    const collected = thisMonthPayments.reduce((sum, p) => sum + p.amount, 0);
    const dueAmount = rollups.reduce((sum, r) => sum + r.dueAmount, 0);
    const cleared = rollups.filter((r) => r.arrears.length === 0).length;
    const expected = villas.length * settings.monthlyAmount;
    return {
      collected,
      dueAmount,
      cleared,
      expected,
      paidVillas: new Set(thisMonthPayments.map((p) => p.villa)).size,
      verifiedCount: thisMonthPayments.length,
    };
  }, [payments, rollups, period, settings.monthlyAmount, villas.length]);

  const series = useMemo(() => lastMonthsSeries(payments), [payments]);

  const topDues = useMemo(
    () => [...rollups].sort((a, b) => b.dueAmount - a.dueAmount).filter((r) => r.dueCount > 0).slice(0, 6),
    [rollups],
  );

  const openReports = reports.filter((r) => r.status !== "resolved");

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-7 w-56" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">
            {MONTHS[period.month - 1]} {period.year} · society office
          </p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Collection overview</h2>
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            {villas.length} villas · ₹{settings.monthlyAmount}/month · dues window {settings.dueWindowFrom}–{settings.dueWindowTo}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/payments">
            <Button variant="secondary" size="sm">
              <ReceiptText className="size-4" /> Ledger
            </Button>
          </Link>
          <Link href="/admin/payments?tab=queue">
            <Button size="sm">
              <BadgeCheck className="size-4" /> Verify ({pendingQueue.length})
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Collected this month"
          value={inr(stats.collected, { compact: true })}
          hint={`${stats.paidVillas}/${villas.length} villas · ${stats.verifiedCount} entries`}
          icon={<IndianRupee className="size-4" />}
          tone="brand"
        />
        <StatCard
          label="Outstanding dues"
          value={inr(stats.dueAmount, { compact: true })}
          hint={`${rollups.reduce((sum, r) => sum + r.dueCount, 0)} unpaid months across all villas`}
          icon={<CircleAlert className="size-4" />}
          tone="danger"
        />
        <StatCard
          label="Awaiting verification"
          value={String(pendingQueue.length)}
          hint={pendingQueue.length ? `${inr(pendingQueue.reduce((s, p) => s + p.amount, 0))} in the queue` : "Queue is clear"}
          icon={<BadgeCheck className="size-4" />}
          tone="warn"
        />
        <StatCard
          label="Open reports"
          value={String(openReports.length)}
          hint={`${users.length} accounts on the portal`}
          icon={<Flag className="size-4" />}
          tone="gold"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <CardHeader
            className="px-0 pt-0"
            title="Collections trend"
            subtitle="Verified amounts received per month"
            action={
              <span className="flex items-center gap-1 text-[11.5px] font-medium text-[var(--brand)]">
                <TrendingUp className="size-3.5" /> live
              </span>
            }
          />
          <div className="mt-4">
            <CollectionChart points={series} />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-[11.5px] text-[var(--muted)]">
            <span>Expected monthly pot · {inr(stats.expected)}</span>
            <span>
              This month{" "}
              <span className="font-mono font-semibold text-[var(--ink)]">
                {Math.round((stats.collected / Math.max(1, stats.expected)) * 100)}%
              </span>{" "}
              of expected
            </span>
          </div>
        </Card>

        <Card className="p-5">
          <CardHeader className="px-0 pt-0" title="Coverage" subtitle="Villas with zero dues" />
          <div className="mt-3 flex items-end justify-between">
            <p className="font-mono text-[30px] font-bold leading-none text-[var(--ink)]">{stats.cleared}</p>
            <p className="text-[12px] text-[var(--muted)]">of {villas.length} villas</p>
          </div>
          <Progress className="mt-3 h-2.5" value={(stats.cleared / Math.max(1, villas.length)) * 100} />
          <div className="mt-4 space-y-2">
            {topDues.slice(0, 4).map((row) => (
              <Link
                key={row.villa}
                href={`/admin/villas?villa=${row.villa}`}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 transition hover:bg-[var(--surface-2)]"
              >
                <span className="grid size-6 place-items-center rounded-md bg-[var(--danger-soft)] font-mono text-[10px] font-bold text-[var(--danger)]">
                  {row.villa}
                </span>
                <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--ink-soft)]">{row.name}</span>
                <span className="font-mono text-[11.5px] font-semibold text-[var(--danger)]">
                  {inr(row.dueAmount, { compact: true })}
                </span>
              </Link>
            ))}
          </div>
          <Link href="/admin/villas">
            <Button variant="ghost" size="sm" full className="mt-3 justify-between">
              All villas <ArrowRight className="size-3.5" />
            </Button>
          </Link>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Verification queue"
            subtitle="Entries waiting for a manual check"
            action={
              <Link href="/admin/payments?tab=queue" className="text-[12.5px] font-medium text-[var(--brand)] hover:underline">
                Open
              </Link>
            }
          />
          <div className="p-2">
            {pendingQueue.length === 0 ? (
              <p className="px-3 py-8 text-center text-[13px] text-[var(--muted)]">Nothing to verify. </p>
            ) : (
              pendingQueue.slice(0, 4).map((payment) => (
                <PaymentRow key={payment.id} payment={payment} showVilla />
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Latest payments"
            subtitle="Most recent verified entries"
            action={
              <Link href="/admin/payments" className="text-[12.5px] font-medium text-[var(--brand)] hover:underline">
                Ledger
              </Link>
            }
          />
          <div className="p-2">
            {payments
              .filter((p) => p.status === "verified")
              .slice(0, 4)
              .map((payment) => (
                <PaymentRow key={payment.id} payment={payment} showVilla />
              ))}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Issue inbox"
          subtitle="Reports raised by villa owners"
          action={
            <Link href="/admin/reports" className="text-[12.5px] font-medium text-[var(--brand)] hover:underline">
              Open inbox
            </Link>
          }
        />
        <div className="p-3">
          {openReports.length === 0 ? (
            <EmptyState icon={<Users className="size-5" />} title="No open reports" description="Owners are happy — nothing pending." />
          ) : (
            <div className="space-y-2">
              {openReports.slice(0, 3).map((report) => (
                <Link
                  key={report.id}
                  href="/admin/reports"
                  className="flex items-center gap-3 rounded-xl border border-[var(--border)] p-3 transition hover:bg-[var(--surface-2)]"
                >
                  <span className="font-mono text-[11px] font-semibold text-[var(--brand)]">{report.code}</span>
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-[var(--ink)]">{report.message}</span>
                  <Badge tone={report.status === "open" ? "warn" : "brand"}>{report.status === "open" ? "New" : "In progress"}</Badge>
                  <span className="hidden text-[11px] text-[var(--muted)] sm:block">{relativeTime(report.createdAt)}</span>
                  <ArrowUpRight className="size-3.5 text-[var(--muted)]" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
