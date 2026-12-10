"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Car, CircleCheck, MessageCircle, PencilLine, Plus, RefreshCw, Search, UserRound, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { PaymentRow } from "@/components/app/payment-row";
import { ShareLogin } from "@/components/app/share-login";
import { Badge, Button, Card, Divider, EmptyState, Field, Input, Progress, Skeleton } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader, Sheet } from "@/components/ui/overlays";
import { formatDate, formatMobile, inr, periodsLabel } from "@/lib/format";
import { villaRollups } from "@/lib/domain";
import { rateForMonth } from "@/lib/billing";
import { currentPeriod } from "@/lib/domain";
import { ROLE_LABELS } from "@/lib/config";
import type { Period, User } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function AdminVillasPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
      <VillasAdmin />
    </Suspense>
  );
}

function VillasAdmin() {
  const { user: me } = useAuth();
  const { payments, users, villas, settings, loading, updateVilla, createLogin } = useData();
  const isAdmin = me?.role === "admin";
  const params = useSearchParams();
  const [search, setSearch] = useState("");
  const [activeVilla, setActiveVilla] = useState<string | null>(params.get("villa"));
  const [sharing, setSharing] = useState<User | null>(null);
  const [parking, setParking] = useState<{ villa: string; extra: number } | null>(null);
  const [parkingSaving, setParkingSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newVilla, setNewVilla] = useState("");
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newExtra, setNewExtra] = useState(0);
  const [newStart, setNewStart] = useState(() => {
    const period = currentPeriod();
    return `${period.year}-${String(period.month).padStart(2, "0")}`;
  });
  const [addingBusy, setAddingBusy] = useState(false);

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

  const openAdd = () => {
    const period = currentPeriod();
    setNewVilla("");
    setNewName("");
    setNewEmail("");
    setNewPassword("");
    setNewExtra(0);
    setNewStart(`${period.year}-${String(period.month).padStart(2, "0")}`);
    setAdding(true);
  };

  const submitAdd = async () => {
    const number = newVilla.trim();
    if (!number) return toast.error("Enter the villa number, for example 51 or 42/2.");
    if (villas.some((row) => row.number === number)) return toast.error(`Villa ${number} already exists.`);
    if (newName.trim().length < 3) return toast.error("Enter the full owner name.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(newEmail.trim())) return toast.error("Enter a valid email address.");
    if (newPassword.length < 8 || !/[a-zA-Z]/.test(newPassword) || !/\d/.test(newPassword)) {
      return toast.error("Use a password of 8+ characters with a letter and a number.");
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(newStart)) return toast.error("Pick the month billing starts from.");
    setAddingBusy(true);
    try {
      const created = await createLogin({
        villa: number,
        ownerName: newName.trim(),
        email: newEmail.trim().toLowerCase(),
        password: newPassword,
        extraVehicles: newExtra,
        billingFrom: newStart,
      });
      toast.success(`Villa ${created.villa} added with a portal login.`);
      setAdding(false);
      setSharing(created);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add the villa.");
    } finally {
      setAddingBusy(false);
    }
  };

  const openOwner = (villa: string) => {
    const account = users.find((u) => u.villa === villa);
    if (!account) {
      toast.error("No portal account is linked to this villa yet. Create one from Team & access.");
      return;
    }
    setSharing(account);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Society office</p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Villas &amp; owners</h2>
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            Owner name, email and mobile numbers are managed here and stored in the database. Owners cannot rename
            themselves from their profile.
          </p>
        </div>
        <div className="flex w-full max-w-sm items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search villa or owner" className="h-10 pl-9" />
          </div>
          {isAdmin && (
            <Button variant="secondary" className="h-10 shrink-0" onClick={openAdd}>
              <Plus className="size-4" /> Add villa
            </Button>
          )}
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
                        {(() => {
                          const account = users.find((u) => u.villa === row.villa);
                          if (!account) return <p className="text-[11px] text-[var(--muted)]">No portal account</p>;
                          return (
                            <>
                              <p className="truncate text-[11px] text-[var(--muted)]">{account.email}</p>
                              <p className="font-mono text-[11px] text-[var(--muted)]">
                                {account.mobiles.length ? account.mobiles.map(formatMobile).join(" · ") : "no mobile saved"}
                                <span className="ml-1.5 font-sans text-[10px] uppercase tracking-[0.08em]">{ROLE_LABELS[account.role]}</span>
                              </p>
                            </>
                          );
                        })()}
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
                          onClick={() => openOwner(row.villa)}
                          aria-label="Owner details and login"
                          title="Owner name, contacts, password & WhatsApp"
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
              <Button variant="secondary" full onClick={() => openOwner(activeRow.villa)}>
                <MessageCircle className="size-3.5" /> Owner &amp; login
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

      <ShareLogin user={sharing} open={!!sharing} withName onOpenChange={(open) => !open && setSharing(null)} />

      <Dialog open={adding} onOpenChange={(open) => !open && setAdding(false)}>
        <DialogContent>
          <DialogHeader
            title="Add a villa"
            description="Creates the villa and its owner login in the database. Billing starts from the month you pick, so nothing earlier shows as dues."
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Villa number" hint="Use 51 for a new villa, or 42/2 for a sub-plot.">
              <Input value={newVilla} onChange={(event) => setNewVilla(event.target.value)} placeholder="51" className="font-mono" />
            </Field>
            <Field label="Billing starts" hint="First month this villa owes maintenance.">
              <Input type="month" value={newStart} onChange={(event) => setNewStart(event.target.value)} />
            </Field>
          </div>
          <Field label="Owner name" className="mt-3">
            <Input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Mr. / Mrs. Full name" />
          </Field>
          <Field label="Login email" className="mt-3" hint="Receipts and password resets go here.">
            <Input value={newEmail} onChange={(event) => setNewEmail(event.target.value)} type="email" placeholder="owner@example.com" />
          </Field>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="First password">
              <div className="flex gap-2">
                <Input value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="font-mono" placeholder="At least 8 characters" />
                <Button
                  variant="secondary"
                  className="shrink-0"
                  title="Generate a password"
                  onClick={() => setNewPassword(`Amrapali@${Math.floor(1000 + Math.random() * 9000)}`)}
                >
                  <RefreshCw className="size-4" />
                </Button>
              </div>
            </Field>
            <Field label="Extra four-wheelers" hint={`Each extra adds ${inr(settings.parkingFee)}/month.`}>
              <Input
                type="number"
                min={0}
                max={3}
                value={newExtra}
                onChange={(event) => setNewExtra(Math.max(0, Math.min(3, Number(event.target.value) || 0)))}
                className="font-mono"
              />
            </Field>
          </div>
          <div className="mt-4 flex gap-2">
            <Button variant="secondary" full onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button full loading={addingBusy} onClick={submitAdd}>
              Add villa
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
