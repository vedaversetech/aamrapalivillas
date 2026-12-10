"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Car, CircleCheck, PencilLine, Search, UserRound, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/components/providers/data-provider";
import { PaymentRow } from "@/components/app/payment-row";
import { Badge, Button, Card, Divider, EmptyState, Field, Input, Progress, Skeleton } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader, Sheet } from "@/components/ui/overlays";
import { formatDate, inr, periodsLabel } from "@/lib/format";
import { villaRollups } from "@/lib/domain";
import { rateForMonth } from "@/lib/billing";
import { ROLE_LABELS } from "@/lib/config";
import type { Period } from "@/lib/types";
import villasData from "@/data/villas.json";
import { cn } from "@/lib/utils";

const seedVillas = villasData as { number: string; name: string }[];

export default function AdminVillasPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
      <VillasAdmin />
    </Suspense>
  );
}

function VillasAdmin() {
  const { payments, users, villas: dbVillas, settings, loading, updateUserRecord, updateVilla } = useData();
  // Names come from the database; the bundled seed file is only a first-paint fallback.
  const villas = dbVillas.length ? dbVillas : seedVillas;
  const params = useSearchParams();
  const [search, setSearch] = useState("");
  const [activeVilla, setActiveVilla] = useState<string | null>(params.get("villa"));
  const [renaming, setRenaming] = useState<{ villa: string; name: string } | null>(null);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  const [parking, setParking] = useState<{ villa: string; extra: number } | null>(null);
  const [parkingSaving, setParkingSaving] = useState(false);

  const rollups = useMemo(
    () => villaRollups(payments, villas, settings.monthlyAmount, undefined, (period) => rateForMonth(settings, period)),
    [payments, settings, villas],
  );

  const filtered = useMemo(() => {
    if (!search) return rollups;
    const needle = search.toLowerCase();
    return rollups.filter(
      (row) => row.villa.toLowerCase().includes(needle) || row.name.toLowerCase().includes(needle),
    );
  }, [rollups, search]);

  const activeRow = rollups.find((row) => row.villa === activeVilla);
  const activePayments = payments.filter((p) => p.villa === activeVilla);
  const activeUser = users.find((u) => u.villa === activeVilla);

  if (loading) return <Skeleton className="h-96 rounded-2xl" />;

  const saveName = async () => {
    if (!renaming || newName.trim().length < 3) {
      toast.error("Enter the full owner name.");
      return;
    }
    const userRecord = users.find((u) => u.villa === renaming.villa);
    if (!userRecord) {
      toast.error("No portal account is linked to this villa yet.");
      return;
    }
    setSaving(true);
    try {
      await updateUserRecord({ ...userRecord, ownerName: newName.trim() });
      toast.success("Owner name updated. Historical receipts keep the old name.");
      setRenaming(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Society office</p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Villas &amp; owners</h2>
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            Owner names are editable only here — owners cannot change them from their profile.
          </p>
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search villa or owner" className="h-10 pl-9" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <MiniStat label="Villas" value={String(villas.length)} />
        <MiniStat label="Fully paid" value={String(rollups.filter((r) => r.arrears.length === 0).length)} tone="success" />
        <MiniStat label="Has dues" value={String(rollups.filter((r) => r.arrears.length > 0).length)} tone="danger" />
      </div>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState title="No villa found" description="Try another number or owner name." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead>
                <tr className="border-b border-[var(--border)] text-[11px] uppercase tracking-[0.1em] text-[var(--muted)]">
                  <th className="px-4 py-3 font-medium">Villa</th>
                  <th className="px-4 py-3 font-medium">Owner</th>
                  <th className="px-4 py-3 font-medium">Coverage</th>
                  <th className="px-4 py-3 font-medium">Last payment</th>
                  <th className="px-4 py-3 font-medium">Parking</th>
                  <th className="px-4 py-3 text-right font-medium">Dues</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => {
                  const totalMonths = row.paidCount + row.dueCount;
                  return (
                    <tr key={row.villa} className="border-b border-[var(--border)]/70 text-[13px]">
                      <td className="px-4 py-3">
                        <button onClick={() => setActiveVilla(row.villa)} className="font-mono text-[12px] font-semibold text-[var(--brand)] hover:underline">
                          #{row.villa}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[var(--ink)]">{row.name}</p>
                        <p className="text-[11px] text-[var(--muted)]">
                          {users.find((u) => u.villa === row.villa) ? ROLE_LABELS[users.find((u) => u.villa === row.villa)!.role] : "No portal account"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Progress className="h-1.5 w-24" value={(row.paidCount / Math.max(1, totalMonths)) * 100} />
                          <span className="font-mono text-[11px] text-[var(--muted)]">
                            {row.paidCount}/{totalMonths}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[12px] text-[var(--muted)]">
                        {row.lastPaidOn ? formatDate(row.lastPaidOn) : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => setParking({ villa: row.villa, extra: users.find((u) => u.villa === row.villa)?.extraVehicles ?? 0 })}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] text-[var(--muted)] hover:bg-[var(--surface-2)]"
                          title="Set extra four-wheelers"
                        >
                          <Car className="size-3.5" />
                          {(() => {
                            const extra = users.find((u) => u.villa === row.villa)?.extraVehicles ?? 0;
                            return extra > 0 ? (
                              <span className="font-semibold text-[var(--gold-strong)]">+{extra}</span>
                            ) : (
                              <span>1</span>
                            );
                          })()}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {row.dueAmount ? (
                          <span className="font-mono text-[12.5px] font-semibold text-[var(--danger)]">{inr(row.dueAmount)}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--success)]">
                            <CircleCheck className="size-3.5" /> clear
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            setRenaming({ villa: row.villa, name: row.name });
                            setNewName(row.name);
                          }}
                          aria-label="Rename owner"
                        >
                          <PencilLine className="size-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Sheet
        open={!!activeRow}
        onOpenChange={(open) => !open && setActiveVilla(null)}
        title={activeRow ? `Villa ${activeRow.villa}` : ""}
        description={activeRow ? `${activeRow.name} · ${activeRow.dueCount ? `${activeRow.dueCount} months pending` : "all dues cleared"}` : undefined}
      >
        {activeRow && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <MiniStat label="Lifetime" value={inr(activeRow.lifetime, { compact: true })} />
              <MiniStat label="Paid" value={`${activeRow.paidCount} mo`} />
              <MiniStat label="Due" value={inr(activeRow.dueAmount, { compact: true })} tone={activeRow.dueAmount ? "danger" : "success"} />
            </div>

            {activeUser ? (
              <div className="rounded-xl border border-[var(--border)] p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]">
                  <UserRound className="size-3" /> Portal account
                </p>
                <dl className="space-y-1.5 text-[12.5px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--muted)]">Email</dt>
                    <dd className="truncate text-[var(--ink)]">{activeUser.email}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--muted)]">Mobiles</dt>
                    <dd className="text-right font-mono text-[11.5px] text-[var(--ink)]">
                      {activeUser.mobiles.length ? activeUser.mobiles.join(", ") : "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--muted)]">Last login</dt>
                    <dd className="text-[var(--ink)]">{activeUser.lastLoginAt ? formatDate(activeUser.lastLoginAt, "full") : "never"}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--muted)]">Role</dt>
                    <dd><Badge tone={activeUser.role === "owner" ? "muted" : "brand"}>{ROLE_LABELS[activeUser.role]}</Badge></dd>
                  </div>
                </dl>
              </div>
            ) : (
              <p className="rounded-xl bg-[var(--warn-soft)] px-3 py-2.5 text-[12px] text-[var(--warn)]">
                No portal account linked. Create one from Team &amp; access.
              </p>
            )}

            {activeRow.arrears.length > 0 && (
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]">Pending months</p>
                <div className="flex flex-wrap gap-1.5">
                  {activeRow.arrears.map((period: Period) => (
                    <span
                      key={`${period.year}-${period.month}`}
                      className="rounded-md bg-[var(--danger-soft)] px-2 py-1 font-mono text-[10.5px] text-[var(--danger)]"
                    >
                      {periodsLabel([period])}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <Divider />

            <div>
              <p className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]">
                Recent entries
                <Link href={`/admin/payments`} className="text-[var(--brand)] normal-case tracking-normal">
                  open ledger
                </Link>
              </p>
              <div className="-mx-2 space-y-0.5">
                {activePayments.slice(0, 6).map((payment) => (
                  <PaymentRow key={payment.id} payment={payment} />
                ))}
                {activePayments.length === 0 && (
                  <p className="px-2 py-4 text-center text-[12.5px] text-[var(--muted)]">No payments on record.</p>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                variant="secondary"
                full
                onClick={() => {
                  setRenaming({ villa: activeRow.villa, name: activeRow.name });
                  setNewName(activeRow.name);
                }}
              >
                <PencilLine className="size-3.5" /> Rename owner
              </Button>
              <Link href={`/admin/payments`} className="flex-1">
                <Button full>
                  <Wallet className="size-4" /> Record payment
                </Button>
              </Link>
            </div>
          </div>
        )}
      </Sheet>

      <Dialog open={!!parking} onOpenChange={(open) => !open && setParking(null)}>
        <DialogContent size="sm">
          <DialogHeader
            title={parking ? `Parking · Villa ${parking.villa}` : "Parking"}
            description={`Every villa may park one four-wheeler free. Each extra one adds ${inr(settings.parkingFee)} to the monthly bill.`}
          />
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2, 3].map((count) => (
              <button
                key={count}
                onClick={() => setParking((prev) => (prev ? { ...prev, extra: count } : prev))}
                className={cn(
                  "rounded-xl border px-2 py-3 text-[12.5px] font-semibold transition",
                  parking?.extra === count
                    ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                    : "border-[var(--border)] text-[var(--ink-soft)] hover:bg-[var(--surface-2)]",
                )}
              >
                {count === 0 ? "1 only" : `+${count} extra`}
                <span className="mt-0.5 block font-mono text-[10.5px] font-normal text-[var(--muted)]">
                  {count === 0 ? "no charge" : `+${inr(count * settings.parkingFee)}/mo`}
                </span>
              </button>
            ))}
          </div>
          <p className="mt-3 rounded-lg bg-[var(--surface-2)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--muted)]">
            This changes the amount this villa pays online from the next payment. Historical receipts are untouched.
          </p>
          <div className="mt-4 flex gap-2">
            <Button variant="secondary" full onClick={() => setParking(null)}>
              Cancel
            </Button>
            <Button
              full
              loading={parkingSaving}
              onClick={async () => {
                if (!parking) return;
                setParkingSaving(true);
                try {
                  await updateVilla(parking.villa, { extraVehicles: parking.extra });
                  toast.success(
                    parking.extra === 0
                      ? `Villa ${parking.villa} billed for the free four-wheeler only.`
                      : `Villa ${parking.villa} now pays ${inr(parking.extra * settings.parkingFee)}/month for parking.`,
                  );
                  setParking(null);
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Could not save the parking setting.");
                } finally {
                  setParkingSaving(false);
                }
              }}
            >
              Save parking
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!renaming} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent size="sm">
          <DialogHeader
            title={`Owner name · Villa ${renaming?.villa ?? ""}`}
            description="This changes the owner name for future entries. Past receipts keep the historical name for accuracy."
          />
          <Field label="Owner name">
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Mr. / Mrs. Full name" />
          </Field>
          <div className="mt-4 flex gap-2">
            <Button variant="secondary" full onClick={() => setRenaming(null)}>
              Cancel
            </Button>
            <Button full loading={saving} onClick={saveName}>
              Save name
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MiniStat({ label, value, tone }: { label: string; value: string; tone?: "success" | "danger" }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
      <p className="text-[10.5px] uppercase tracking-[0.1em] text-[var(--muted)]">{label}</p>
      <p
        className={cn(
          "mt-0.5 font-mono text-[15px] font-semibold",
          tone === "success" ? "text-[var(--success)]" : tone === "danger" ? "text-[var(--danger)]" : "text-[var(--ink)]",
        )}
      >
        {value}
      </p>
    </div>
  );
}
