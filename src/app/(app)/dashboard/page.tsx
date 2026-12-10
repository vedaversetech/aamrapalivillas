"use client";

import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CircleCheck,
  IndianRupee,
  ReceiptText,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { useData, driveProgress } from "@/components/providers/data-provider";
import { PeriodGrid } from "@/components/app/period-grid";
import { PaymentRow } from "@/components/app/payment-row";
import { Badge, Button, Card, CardHeader, Progress, Skeleton, SkeletonCard } from "@/components/ui/primitives";
import { inr, periodsLabel, relativeTime } from "@/lib/format";
import { currentPeriod } from "@/lib/domain";
import { MONTHS } from "@/lib/config";

export default function DashboardPage() {
  const { user } = useAuth();
  const { loading, grid, summary, myPayments, drives, payments, settings } = useData();
  const period = currentPeriod();
  const thisMonth = grid.find((cell) => cell.period.month === period.month);
  const paidThisYear = grid.filter((cell) => cell.state === "paid").length;
  const firstName = user?.ownerName.replace(/^(Mr|Mrs|Ms|Dr)\.?\s+/i, "").split(" ")[0] ?? "";
  const activeDrives = drives.filter((d) => d.active).slice(0, 2);
  const recent = myPayments.slice(0, 5);

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-6 w-56" />
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <Card className="p-6">
              <Skeleton className="mb-4 h-3 w-28" />
              <Skeleton className="mb-2 h-10 w-48" />
              <Skeleton className="h-4 w-64" />
              <div className="mt-6 flex gap-2">
                <Skeleton className="h-11 w-32" />
                <Skeleton className="h-11 w-32" />
              </div>
            </Card>
          </div>
          <div className="space-y-4">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        </div>
        <Card className="p-5">
          <Skeleton className="mb-4 h-4 w-40" />
          <div className="grid grid-cols-6 gap-2">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        </Card>
      </div>
    );
  }

  const monthState = thisMonth?.state ?? "due";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">
            {MONTHS[period.month - 1]} {period.year}
          </p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Namaste, {firstName}</h2>
        </div>
        <Badge tone={summary.dueCount ? "warn" : "success"}>
          {summary.dueCount ? `${summary.dueCount} month${summary.dueCount > 1 ? "s" : ""} pending` : "All dues cleared"}
        </Badge>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="relative overflow-hidden lg:col-span-2">
          <div className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-[var(--brand)] opacity-[0.07]" />
          <div className="pointer-events-none absolute -bottom-24 -left-10 size-48 rounded-full bg-[var(--gold)] opacity-[0.1]" />
          <div className="relative p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-[var(--muted)]">
                  Outstanding balance
                </p>
                <p className="mt-1.5 text-[36px] font-bold leading-none tracking-tight text-[var(--ink)] tabular">
                  {inr(summary.dueAmount)}
                </p>
                <p className="mt-2 text-[12.5px] text-[var(--muted)]">
                  {summary.dueCount
                    ? `${summary.dueCount} month${summary.dueCount > 1 ? "s" : ""} · ₹${settings.monthlyAmount}/month`
                    : `Nothing pending. Next cycle opens on the ${settings.dueWindowFrom}${ordinal(settings.dueWindowFrom)}.`}
                </p>
              </div>
              <div className="hidden shrink-0 sm:block">
                {monthState === "paid" ? (
                  <div className="stamp rounded-lg px-3 py-1.5 text-[12px] font-bold">PAID</div>
                ) : monthState === "review" ? (
                  <div className="stamp rounded-lg px-3 py-1.5 text-[12px] font-bold" style={{ borderColor: "var(--warn)", color: "var(--warn)" }}>
                    IN REVIEW
                  </div>
                ) : (
                  <div className="stamp rounded-lg px-3 py-1.5 text-[12px] font-bold" style={{ borderColor: "var(--danger)", color: "var(--danger)" }}>
                    DUE
                  </div>
                )}
              </div>
            </div>

            <div className="my-4 border-t border-dashed border-[var(--border-strong)]" />

            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--muted)]">This month</p>
                <p className="mt-0.5 text-[13px] font-semibold text-[var(--ink)]">
                  {monthState === "paid" ? "Paid" : monthState === "review" ? "Awaiting verification" : `₹${settings.monthlyAmount} due`}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--muted)]">Paid till date</p>
                <p className="mt-0.5 text-[13px] font-semibold text-[var(--ink)]">{summary.paidCount} months</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--muted)]">Lifetime</p>
                <p className="mt-0.5 font-mono text-[13px] font-semibold text-[var(--ink)]">{inr(summary.totalLifetime)}</p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/pay">
                <Button>
                  <IndianRupee className="size-4" /> Pay maintenance
                </Button>
              </Link>
              <Link href="/payments">
                <Button variant="secondary">
                  <ReceiptText className="size-4" /> View receipts
                </Button>
              </Link>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-[12.5px] font-medium text-[var(--muted)]">This year</p>
              <TrendingUp className="size-4 text-[var(--brand)]" />
            </div>
            <p className="mt-2 font-mono text-[24px] font-bold tracking-tight text-[var(--ink)]">
              {inr(paidThisYear * settings.monthlyAmount)}
            </p>
            <p className="mt-1 text-[11.5px] text-[var(--muted)]">
              across {paidThisYear} verified month{paidThisYear === 1 ? "" : "s"} of {period.year}
            </p>
            <Progress className="mt-3" value={(paidThisYear / 12) * 100} />
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-[12.5px] font-medium text-[var(--muted)]">Next due</p>
              <CalendarClock className="size-4 text-[var(--gold)]" />
            </div>
            {summary.arrears.length ? (
              <>
                <p className="mt-2 text-[19px] font-bold tracking-tight text-[var(--ink)]">
                  {periodsLabel([summary.arrears[0]])}
                </p>
                <p className="mt-1 text-[11.5px] text-[var(--muted)]">
                  Pay between {settings.dueWindowFrom}–{settings.dueWindowTo} to avoid a reminder.
                </p>
                <Link href={`/pay?periods=${summary.arrears[0].year}-${String(summary.arrears[0].month).padStart(2, "0")}`}>
                  <Button variant="soft" size="sm" full className="mt-3">
                    Clear oldest month <ArrowRight className="size-3.5" />
                  </Button>
                </Link>
              </>
            ) : (
              <>
                <p className="mt-2 flex items-center gap-1.5 text-[15px] font-semibold text-[var(--success)]">
                  <CircleCheck className="size-4" /> Nothing pending
                </p>
                <p className="mt-1 text-[11.5px] text-[var(--muted)]">Thank you for staying up to date.</p>
              </>
            )}
          </Card>
        </div>
      </div>

      <Card className="p-5">
        <CardHeader
          className="px-0 pt-0"
          title={`${period.year} payment calendar`}
          subtitle="Tap a due month to pre-select it while paying"
          action={
            <Link href="/payments" className="hidden items-center gap-1 text-[12.5px] font-medium text-[var(--brand)] hover:underline sm:flex">
              Full history <ArrowUpRight className="size-3.5" />
            </Link>
          }
        />
        <div className="mt-4">
          <PeriodGrid cells={grid} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-4 text-[11.5px] text-[var(--muted)]">
          <Legend className="bg-[var(--brand)]" label="Paid" />
          <Legend className="bg-[var(--warn)]" label="In review" />
          <Legend className="bg-[var(--danger)]" label="Due" />
          <Legend className="bg-[var(--border-strong)]" label="Upcoming" />
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Recent activity" subtitle="Your last five payment entries" />
          <div className="p-2">
            {recent.length === 0 ? (
              <p className="px-3 py-8 text-center text-[13px] text-[var(--muted)]">No payments recorded yet.</p>
            ) : (
              recent.map((payment) => (
                <Link key={payment.id} href={`/payments?focus=${payment.id}`} className="block">
                  <PaymentRow payment={payment} />
                </Link>
              ))
            )}
          </div>
          <div className="border-t border-[var(--border)] p-3">
            <Link href="/payments">
              <Button variant="ghost" size="sm" full className="justify-between">
                See all payments <ArrowRight className="size-3.5" />
              </Button>
            </Link>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Society drives"
            subtitle="Festival & special collections"
            action={
              <Link href="/drives" className="text-[12.5px] font-medium text-[var(--brand)] hover:underline">
                All
              </Link>
            }
          />
          <div className="space-y-2 p-3">
            {activeDrives.length === 0 && (
              <p className="px-2 py-8 text-center text-[13px] text-[var(--muted)]">No active drives right now.</p>
            )}
            {activeDrives.map((drive) => {
              const progress = driveProgress(payments, drive);
              const goal = drive.amount * 51;
              const contributed = progress.contributions.some((c) => c.villa === user?.villa);
              return (
                <Link
                  key={drive.id}
                  href={`/drives?drive=${drive.id}`}
                  className="flex items-center gap-3 rounded-xl border border-[var(--border)] p-3 transition hover:border-[var(--brand)]/40 hover:bg-[var(--surface-2)]"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--gold-soft)] text-[18px]">
                    {drive.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-[var(--ink)]">{drive.title}</p>
                    <p className="text-[11.5px] text-[var(--muted)]">
                      {contributed ? "You contributed" : `${inr(drive.amount)}${drive.flexibleAmount ? "+" : ""} suggested`} ·{" "}
                      {progress.contributors}/51 villas
                    </p>
                    <Progress className="mt-1.5 h-1.5" value={(progress.collected / Math.max(1, goal)) * 100} />
                  </div>
                  <Sparkles className="size-4 text-[var(--gold)]" />
                </Link>
              );
            })}
          </div>
          <div className="border-t border-[var(--border)] p-3">
            <p className="flex items-center gap-1.5 px-1 text-[11.5px] text-[var(--muted)]">
              <span className="size-1.5 rounded-full bg-[var(--gold)]" />
              Collections are tracked separately from maintenance.
            </p>
          </div>
        </Card>
      </div>

      {user?.lastLoginAt && (
        <p className="pb-2 text-center text-[11px] text-[var(--muted)]">
          Last sign-in {relativeTime(user.lastLoginAt)} · session valid for 7 days
        </p>
      )}
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2.5 rounded-[3px] ${className}`} />
      {label}
    </span>
  );
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}
