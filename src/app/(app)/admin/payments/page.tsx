"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BadgeCheck,
  Download,
  ExternalLink,
  Filter,
  Pencil,
  Plus,
  Search,
  ShieldX,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { StatusBadge } from "@/components/app/status-badge";
import {
  Button,
  Card,
  Divider,
  EmptyState,
  Field,
  Input,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader, NativeSelect, Sheet, Tabs, TabsList, TabsTrigger } from "@/components/ui/overlays";
import { PAYMENT_MODES } from "@/lib/config";
import { formatDate, inr, periodsLabel, todayISO } from "@/lib/format";
import { saveBlob } from "@/lib/utils";
import type { Payment } from "@/lib/types";
import villasData from "@/data/villas.json";

const seedVillas = villasData as { number: string; name: string }[];

export default function AdminPaymentsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
      <PaymentsAdmin />
    </Suspense>
  );
}

function PaymentsAdmin() {
  const { user } = useAuth();
  const { payments, loading, pendingQueue, reviewPayment, editPayment, removePayment, addPayment, users, settings, villas: dbVillas } = useData();
  const villaNames = dbVillas.length ? dbVillas : seedVillas;
  const params = useSearchParams();
  const [tab, setTab] = useState<"all" | "queue">(params.get("tab") === "queue" ? "queue" : "all");
  const [search, setSearch] = useState("");
  const [year, setYear] = useState("all");
  const [status, setStatus] = useState("all");
  const [mode, setMode] = useState("all");
  const [active, setActive] = useState<Payment | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [editing, setEditing] = useState<Payment | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Payment | null>(null);
  const [confirmVerify, setConfirmVerify] = useState<Payment | null>(null);

  const years = useMemo(
    () => [...new Set(payments.map((p) => new Date(p.paidOn).getFullYear()))].sort((a, b) => b - a),
    [payments],
  );

  const filtered = useMemo(() => {
    const base = tab === "queue" ? pendingQueue : payments;
    return base.filter((payment) => {
      if (year !== "all" && new Date(payment.paidOn).getFullYear() !== Number(year)) return false;
      if (status !== "all" && payment.status !== status) return false;
      if (mode !== "all" && payment.mode !== mode) return false;
      if (search) {
        const needle = search.toLowerCase();
        if (
          !payment.villa.toLowerCase().includes(needle) &&
          !payment.ownerName.toLowerCase().includes(needle) &&
          !payment.tid.toLowerCase().includes(needle)
        )
          return false;
      }
      return true;
    });
  }, [payments, pendingQueue, tab, year, status, mode, search]);

  const totals = useMemo(
    () => ({
      amount: filtered.reduce((sum, p) => sum + p.amount, 0),
      verified: filtered.filter((p) => p.status === "verified").length,
      pending: filtered.filter((p) => p.status === "pending").length,
    }),
    [filtered],
  );

  const exportCsv = () => {
    const header = ["Villa", "Owner", "Email", "Kind", "Periods", "Amount", "Paid on", "Mode", "TID", "Status", "Source"];
    const lines = filtered.map((p) => [
      p.villa,
      p.ownerName,
      p.email,
      p.kind,
      p.periods.map((x) => `${x.year}-${x.month}`).join(" | "),
      p.amount,
      p.paidOn,
      p.mode,
      p.tid,
      p.status,
      p.source,
    ]);
    const csv = [header, ...lines]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    saveBlob(`amrapali-payments-${todayISO()}.csv`, new Blob([csv], { type: "text/csv;charset=utf-8" }));
    toast.success(`Exported ${filtered.length} rows`);
  };

  const approve = async (payment: Payment) => {
    setBusy(true);
    try {
      await reviewPayment(payment.id, "verified");
      toast.success(`Villa ${payment.villa} verified for ${periodsLabel(payment.periods)}`);
      setConfirmVerify(null);
      setActive(null);
    } finally {
      setBusy(false);
    }
  };

  const reject = async (payment: Payment) => {
    if (reason.trim().length < 4) {
      toast.error("Add a short reason so the owner knows what to fix.");
      return;
    }
    setBusy(true);
    try {
      await reviewPayment(payment.id, "rejected", reason.trim());
      toast.success("Payment rejected and reason shared with the owner.");
      setRejecting(false);
      setActive(null);
      setReason("");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-14 rounded-xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Society office</p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Payments ledger</h2>
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            Verify proofs, correct entries and export the books.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={exportCsv}>
            <Download className="size-4" /> CSV
          </Button>
          <Button size="sm" onClick={() => setManualOpen(true)}>
            <Plus className="size-4" /> Manual entry
          </Button>
        </div>
      </div>

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={tab} onValueChange={(value) => setTab(value as "all" | "queue")}>
            <TabsList>
              <TabsTrigger value="all">All entries</TabsTrigger>
              <TabsTrigger value="queue">Queue ({pendingQueue.length})</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search villa, owner or transaction ID"
              className="h-10 pl-9"
            />
          </div>
          <NativeSelect value={year} onChange={(e) => setYear(e.target.value)} className="h-10 w-auto">
            <option value="all">Year</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-auto">
            <option value="all">Status</option>
            <option value="verified">Verified</option>
            <option value="pending">In review</option>
            <option value="rejected">Rejected</option>
          </NativeSelect>
          <NativeSelect value={mode} onChange={(e) => setMode(e.target.value)} className="h-10 w-auto">
            <option value="all">Mode</option>
            {PAYMENT_MODES.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </NativeSelect>
          <span className="ml-auto flex items-center gap-1 text-[11.5px] text-[var(--muted)]">
            <Filter className="size-3" /> {filtered.length} records · {inr(totals.amount)}
          </span>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState title="Nothing here" description="No payments match the current filters." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left">
              <thead>
                <tr className="border-b border-[var(--border)] text-[11px] uppercase tracking-[0.1em] text-[var(--muted)]">
                  <th className="px-4 py-3 font-medium">Villa / Owner</th>
                  <th className="px-4 py-3 font-medium">Period</th>
                  <th className="px-4 py-3 font-medium">Paid on</th>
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
                    className="border-b border-[var(--border)]/70 text-[13px] transition hover:bg-[var(--surface-2)]"
                  >
                    <td className="px-4 py-3">
                      <button onClick={() => setActive(payment)} className="text-left">
                        <p className="font-medium text-[var(--ink)]">
                          <span className="mr-1.5 font-mono text-[11.5px] text-[var(--muted)]">#{payment.villa}</span>
                          {payment.ownerName}
                        </p>
                        <p className="text-[11.5px] text-[var(--muted)]">{payment.email}</p>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[var(--ink-soft)]">
                      {payment.kind === "drive" ? "Drive" : periodsLabel(payment.periods)}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[var(--muted)]">{formatDate(payment.paidOn)}</td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-[11.5px] text-[var(--muted)]">{payment.tid || "—"}</p>
                      <p className="text-[10.5px] text-[var(--muted)]">{payment.mode}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[var(--ink)]">{inr(payment.amount)}</td>
                    <td className="px-4 py-3 text-right">
                      <StatusBadge status={payment.status} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-1">
                        {payment.status === "pending" ? (
                          <Button size="sm" variant="soft" onClick={() => setConfirmVerify(payment)}>
                            <BadgeCheck className="size-3.5" /> Verify
                          </Button>
                        ) : null}
                        <Button size="icon" variant="ghost" onClick={() => setEditing(payment)} aria-label="Edit">
                          <Pencil className="size-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Detail sheet */}
      <Sheet
        open={!!active}
        onOpenChange={(open) => {
          if (!open) {
            setActive(null);
            setRejecting(false);
            setReason("");
          }
        }}
        title={active ? `Villa ${active.villa} · ${inr(active.amount)}` : ""}
        description={active ? `${periodsLabel(active.periods)} · ${active.mode}` : undefined}
      >
        {active && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <StatusBadge status={active.status} />
              <span className="text-[11.5px] text-[var(--muted)]">
                source: {active.source} · {formatDate(active.createdAt, "full")}
              </span>
            </div>

            <dl className="space-y-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--receipt)] p-4 text-[12.5px]">
              <Row label="Owner" value={active.ownerName} />
              <Row label="Email" value={active.email} />
              <Row label="Transaction ID" value={active.tid || "—"} mono />
              <Row label="Paid on" value={formatDate(active.paidOn)} />
              {active.note && <Row label="Note" value={active.note} />}
              {active.reviewedBy && <Row label="Reviewed by" value={`${active.reviewedBy} · ${formatDate(active.reviewedAt ?? "", "full")}`} />}
              {active.rejectReason && <Row label="Reject reason" value={active.rejectReason} />}
            </dl>

            {active.proofUrl ? (
              <a href={active.proofUrl} target="_blank" rel="noreferrer" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={active.proofUrl}
                  alt="Payment proof"
                  className="max-h-72 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] object-contain"
                />
                <p className="mt-1.5 flex items-center justify-center gap-1 text-[11.5px] text-[var(--brand)]">
                  Open full size <ExternalLink className="size-3" />
                </p>
              </a>
            ) : (
              <p className="rounded-xl bg-[var(--surface-2)] px-3 py-2.5 text-[12px] text-[var(--muted)]">
                No proof attached (migrated record).
              </p>
            )}

            {rejecting ? (
              <div className="space-y-2">
                <Field label="Reason for rejection">
                  <Textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Amount does not match the UTR, screenshot is unreadable"
                    className="min-h-20"
                    maxLength={200}
                  />
                </Field>
                <div className="flex gap-2">
                  <Button variant="secondary" full onClick={() => setRejecting(false)}>
                    Cancel
                  </Button>
                  <Button variant="danger" full loading={busy} onClick={() => void reject(active)}>
                    Confirm reject
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {active.status !== "verified" && (
                  <Button full loading={busy} onClick={() => setConfirmVerify(active)}>
                    <BadgeCheck className="size-4" /> Verify payment
                  </Button>
                )}
                {active.status !== "rejected" && (
                  <Button variant="secondary" full onClick={() => setRejecting(true)}>
                    <ShieldX className="size-4" /> Reject with reason
                  </Button>
                )}
                <div className="flex gap-2">
                  <Button variant="ghost" full onClick={() => setEditing(active)}>
                    <Pencil className="size-3.5" /> Edit entry
                  </Button>
                  <Button variant="ghost" full onClick={() => setConfirmDelete(active)}>
                    <Trash2 className="size-3.5" /> Delete
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Sheet>

      <EditPaymentDialog
        payment={editing}
        onClose={() => setEditing(null)}
        onSave={async (patch) => {
          if (!editing) return;
          await editPayment(editing.id, patch);
          toast.success("Entry updated.");
          setEditing(null);
          setActive(null);
        }}
      />

      <ManualEntryDialog
        villas={villaNames}
        open={manualOpen}
        onOpenChange={setManualOpen}
        rate={settings.monthlyAmount}
        onSubmit={async (input) => {
          const email = users.find((u) => u.villa === input.villa)?.email ?? "";
          const created = await addPayment({ ...input, source: "admin", email });
          await reviewPayment(created.id, "verified");
        }}
        onDone={() => {
          toast.success("Manual entry recorded as verified.");
          setManualOpen(false);
        }}
        adminName={user?.ownerName ?? "office"}
      />

      <Dialog open={!!confirmVerify} onOpenChange={(open) => !open && setConfirmVerify(null)}>
        <DialogContent size="sm">
          <DialogHeader
            title="Mark this payment as verified?"
            description="The selected months will show as paid for the owner and their receipt becomes final."
          />
          {confirmVerify && (
            <dl className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-[12.5px]">
              <Row label="Villa" value={`#${confirmVerify.villa} · ${confirmVerify.ownerName}`} />
              <Row label="Period" value={periodsLabel(confirmVerify.periods)} />
              <Row label="Amount" value={inr(confirmVerify.amount)} mono />
              <Row label="Transaction" value={confirmVerify.tid || "—"} mono />
            </dl>
          )}
          <div className="flex gap-2">
            <Button variant="secondary" full onClick={() => setConfirmVerify(null)}>
              Cancel
            </Button>
            <Button
              full
              loading={busy}
              onClick={() => {
                if (confirmVerify) void approve(confirmVerify);
              }}
            >
              <BadgeCheck className="size-4" /> Confirm verified
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirmDelete} onOpenChange={(open) => !open && setConfirmDelete(null)}>
        <DialogContent size="sm">
          <DialogHeader
            title="Delete this payment?"
            description="This removes the record and receipts for this transaction. Prefer rejecting if the owner should re-submit."
          />
          <div className="flex gap-2">
            <Button variant="secondary" full onClick={() => setConfirmDelete(null)}>
              Keep
            </Button>
            <Button
              variant="danger"
              full
              onClick={async () => {
                if (!confirmDelete) return;
                await removePayment(confirmDelete.id);
                toast.success("Entry deleted.");
                setConfirmDelete(null);
                setActive(null);
              }}
            >
              Delete entry
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-[var(--muted)]">{label}</dt>
      <dd className={`text-right text-[var(--ink)] ${mono ? "font-mono text-[11.5px]" : ""}`}>{value}</dd>
    </div>
  );
}

function EditPaymentDialog({
  payment,
  onClose,
  onSave,
}: {
  payment: Payment | null;
  onClose: () => void;
  onSave: (patch: Partial<Payment>) => Promise<void>;
}) {
  const [amount, setAmount] = useState(payment?.amount ?? 0);
  const [tid, setTid] = useState(payment?.tid ?? "");
  const [paidOn, setPaidOn] = useState(payment?.paidOn ?? todayISO());
  const [mode, setMode] = useState<Payment["mode"]>(payment?.mode ?? "UPI");
  const [saving, setSaving] = useState(false);

  // reset when a new payment is opened
  const key = payment?.id ?? "";
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setAmount(payment?.amount ?? 0);
    setTid(payment?.tid ?? "");
    setPaidOn(payment?.paidOn ?? todayISO());
    setMode(payment?.mode ?? "UPI");
  }

  if (!payment) return null;

  return (
    <Dialog open={!!payment} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader title={`Edit entry · Villa ${payment.villa}`} description="Every change is written to the audit log." />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Amount">
            <Input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="font-mono" />
          </Field>
          <Field label="Paid on">
            <Input type="date" max={todayISO()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          </Field>
          <Field label="Transaction ID">
            <Input value={tid} onChange={(e) => setTid(e.target.value.toUpperCase())} className="font-mono" />
          </Field>
          <Field label="Mode">
            <NativeSelect value={mode} onChange={(e) => setMode(e.target.value as Payment["mode"])}>
              {PAYMENT_MODES.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </NativeSelect>
          </Field>
        </div>
        <Divider className="my-4" />
        <div className="flex gap-2">
          <Button variant="secondary" full onClick={onClose}>
            Cancel
          </Button>
          <Button
            full
            loading={saving}
            onClick={async () => {
              setSaving(true);
              try {
                await onSave({ amount, tid, paidOn, mode });
              } finally {
                setSaving(false);
              }
            }}
          >
            Save changes
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ManualEntryDialog({
  villas,
  open,
  onOpenChange,
  rate,
  onSubmit,
  onDone,
  adminName,
}: {
  villas: { number: string; name: string }[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rate: number;
  onSubmit: (input: {
    villa: string;
    ownerName: string;
    email: string;
    kind: "maintenance";
    periods: { year: number; month: number }[];
    amount: number;
    paidOn: string;
    mode: Payment["mode"];
    tid: string;
    note?: string;
  }) => Promise<void>;
  onDone: () => void;
  adminName: string;
}) {
  const [villa, setVilla] = useState("1");
  const [year, setYear] = useState(new Date().getFullYear());
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [amount, setAmount] = useState(rate);
  const [mode, setMode] = useState<Payment["mode"]>("Cash");
  const [tid, setTid] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const selected = villas.find((v) => v.number === villa);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader
          title="Manual entry"
          description={`Record a payment collected in cash or adjusted by ${adminName}. It is saved as verified.`}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Villa">
            <NativeSelect
              value={villa}
              onChange={(e) => {
                setVilla(e.target.value);
                const name = villas.find((v) => v.number === e.target.value)?.name ?? "";
                void name;
              }}
            >
              {villas.map((v) => (
                <option key={v.number} value={v.number}>
                  #{v.number} · {v.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Amount">
            <Input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="font-mono" />
          </Field>
          <Field label="Year">
            <Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} />
          </Field>
          <Field label="Month">
            <NativeSelect value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {Array.from({ length: 12 }).map((_, i) => (
                <option key={i} value={i + 1}>
                  {new Date(2024, i, 1).toLocaleString("en-IN", { month: "long" })}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Mode">
            <NativeSelect value={mode} onChange={(e) => setMode(e.target.value as Payment["mode"])}>
              {PAYMENT_MODES.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Reference / receipt no.">
            <Input value={tid} onChange={(e) => setTid(e.target.value.toUpperCase())} placeholder="CASH-123" className="font-mono" />
          </Field>
          <Field label="Note" className="sm:col-span-2">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16" maxLength={200} />
          </Field>
        </div>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" full onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            full
            loading={saving}
            onClick={async () => {
              if (!selected) return;
              if (!tid) return toast.error("Add a reference number for the manual entry.");
              setSaving(true);
              try {
                await onSubmit({
                  villa,
                  ownerName: selected.name,
                  email: "",
                  kind: "maintenance",
                  periods: [{ year, month }],
                  amount,
                  paidOn: todayISO(),
                  mode,
                  tid: tid.replace(/[^A-Z0-9]/g, ""),
                  note: note || undefined,
                });
                onDone();
              } finally {
                setSaving(false);
              }
            }}
          >
            Save entry
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
