"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarClock, PartyPopper, Sparkles, Users } from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { useData, driveProgress } from "@/components/providers/data-provider";
import { ContributionSheet } from "@/components/app/contribution-sheet";
import { Badge, Button, Card, EmptyState, Progress, Skeleton } from "@/components/ui/primitives";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/overlays";
import { formatDate, inr } from "@/lib/format";
import type { Drive } from "@/lib/types";

export default function DrivesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
      <DrivesInner />
    </Suspense>
  );
}

function DrivesInner() {
  const { user } = useAuth();
  const { drives, payments, loading } = useData();
  const params = useSearchParams();
  const [tab, setTab] = useState<"active" | "past">("active");
  const [activeDrive, setActiveDrive] = useState<Drive | null>(null);

  const preset = params.get("drive");
  const presetDrive = drives.find((d) => d.id === preset) ?? null;

  const list = useMemo(
    () => drives.filter((drive) => (tab === "active" ? drive.active : !drive.active)),
    [drives, tab],
  );

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-44 rounded-2xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Society collections</p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Festival & special drives</h2>
          <p className="mt-1 max-w-[56ch] text-[13px] text-[var(--muted)]">
            Contributions are tracked separately from monthly maintenance, so every rupee has a purpose and a receipt.
          </p>
        </div>
        <Tabs value={tab} onValueChange={(value) => setTab(value as "active" | "past")}>
          <TabsList>
            <TabsTrigger value="active">Active</TabsTrigger>
            <TabsTrigger value="past">Closed</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {list.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<PartyPopper className="size-6" />}
            title={tab === "active" ? "No active drives" : "No closed drives yet"}
            description="The society office will publish a drive here whenever a festival or special collection is planned."
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {list.map((drive) => {
            const progress = driveProgress(payments, drive);
            const goal = drive.amount * 51;
            const mine = progress.contributions.filter((c) => c.villa === user?.villa);
            const myTotal = mine.reduce((sum, c) => sum + c.amount, 0);
            const myPending = payments
              .filter((p) => p.driveId === drive.id && p.villa === user?.villa && p.status === "pending")
              .reduce((sum, p) => sum + p.amount, 0);
            return (
              <Card key={drive.id} className="relative overflow-hidden p-5">
                <div className="pointer-events-none absolute -right-8 -top-10 size-28 rounded-full bg-[var(--gold)] opacity-[0.09]" />
                <div className="relative">
                  <div className="flex items-start gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--gold-soft)] text-[20px]">
                      {drive.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[14.5px] font-semibold leading-snug text-[var(--ink)]">{drive.title}</h3>
                        {drive.active ? <Badge tone="gold">Open</Badge> : <Badge>Closed</Badge>}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-[var(--muted)]">{drive.description}</p>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <Metric label="Suggested" value={`${inr(drive.amount)}${drive.flexibleAmount ? "+" : ""}`} />
                    <Metric label="Collected" value={inr(progress.collected, { compact: true })} />
                    <Metric label="Villas" value={`${progress.contributors}/51`} />
                  </div>

                  <Progress className="mt-3" value={(progress.collected / Math.max(1, goal)) * 100} />

                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--muted)]">
                      <span className="flex items-center gap-1">
                        <CalendarClock className="size-3" /> due {formatDate(drive.dueDate)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Users className="size-3" /> {progress.contributors} paid
                      </span>
                    </div>
                    {myTotal > 0 ? (
                      <div className="flex flex-col items-end gap-1">
                        <Badge tone="success">You paid {inr(myTotal)}</Badge>
                        {myPending > 0 && <Badge tone="gold">{inr(myPending)} in review</Badge>}
                      </div>
                    ) : myPending > 0 ? (
                      <Badge tone="gold">{inr(myPending)} in review</Badge>
                    ) : drive.active ? (
                      <Button size="sm" onClick={() => setActiveDrive(drive)}>
                        <Sparkles className="size-3.5" /> Contribute
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {presetDrive && presetDrive.active && !activeDrive && (
        <div className="rounded-xl border border-[var(--brand)]/30 bg-[var(--brand-soft)] p-3 text-[12.5px] text-[var(--brand-strong)]">
          You opened <span className="font-semibold">{presetDrive.title}</span>. Tap Contribute on the card above to pay.
        </div>
      )}

      <ContributionSheet
        drive={activeDrive}
        open={!!activeDrive}
        onOpenChange={(open) => !open && setActiveDrive(null)}
      />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-[var(--surface-2)] py-1.5">
      <p className="text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">{label}</p>
      <p className="font-mono text-[12.5px] font-semibold text-[var(--ink)]">{value}</p>
    </div>
  );
}
