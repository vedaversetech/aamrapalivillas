"use client";

import { useState } from "react";
import Link from "next/link";
import { BellRing, Building2, CalendarRange, DatabaseZap, KeyRound, Lock, Save, ScrollText, Upload } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { Badge, Button, Card, CardHeader, Divider, Field, Input, Skeleton, Textarea } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader, Switch } from "@/components/ui/overlays";
import { DEMO_MODE, LEDGER_START_YEAR } from "@/lib/config";
import { currentRate, rateForMonth } from "@/lib/billing";
import { formatDate } from "@/lib/format";
import { settingsSchema, zodErrors } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { inr, paymentCode } from "@/lib/format";

export default function AdminSettingsPage() {
  const { user, backend } = useAuth();
  const { settings, audit, payments, loading, updateSettings } = useData();
  const [form, setForm] = useState(settings);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [rateFrom, setRateFrom] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });

  // keep local form in sync with loaded settings
  const [loadedFor, setLoadedFor] = useState(settings.monthlyAmount);
  if (!dirty && loadedFor !== settings.monthlyAmount) {
    setLoadedFor(settings.monthlyAmount);
    setForm(settings);
  }

  const isAdmin = user?.role === "admin";

  /** Years with money already recorded can never be closed for payment. */
  const lockedYears = new Set<number>();
  for (const payment of payments) {
    if (payment.status === "rejected") continue;
    for (const period of payment.periods) lockedYears.add(period.year);
  }

  const chosenYears = [...(form.paymentYears ?? [])].sort((a, b) => a - b);
  const nextYearToAdd = Math.max(new Date().getFullYear() + 1, ...chosenYears) + 1;
  const yearOptions = Array.from(
    { length: Math.max(...chosenYears, nextYearToAdd) - LEDGER_START_YEAR + 1 },
    (_, i) => LEDGER_START_YEAR + i,
  );

  const toggleYear = (year: number) => {
    setDirty(true);
    setErrors({ ...errors, paymentYears: "" });
    const has = chosenYears.includes(year);
    if (has) {
      if (lockedYears.has(year)) {
        toast.error(`${year} cannot be closed — payments are already recorded for that year.`);
        return;
      }
      if (chosenYears.length === 1) {
        toast.error("Keep at least one year open for payment.");
        return;
      }
      setForm({ ...form, paymentYears: chosenYears.filter((value) => value !== year) });
      return;
    }
    setForm({ ...form, paymentYears: [...chosenYears, year].sort((a, b) => a - b) });
  };

  const save = async () => {
    const parsed = settingsSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error));
      return;
    }
    if (form.dueWindowFrom > form.dueWindowTo) {
      setErrors({ dueWindowTo: "End day must be after the start day" });
      return;
    }
    setSaving(true);
    try {
      // A changed amount becomes a new effective-dated rate, so unpaid months
      // from before this month keep the price that applied to them.
      const history = [...(form.rateHistory ?? [])].sort((a, b) => a.from.localeCompare(b.from));
      const latest = history.at(-1);
      const nextHistory =
        !latest || latest.amount !== form.monthlyAmount
          ? [...history.filter((entry) => entry.from !== rateFrom), { from: rateFrom, amount: form.monthlyAmount }].sort(
              (a, b) => a.from.localeCompare(b.from),
            )
          : history;
      await updateSettings({ ...form, rateHistory: nextHistory });
      toast.success("Society settings saved.");
      setConfirm(false);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Skeleton className="h-96 rounded-2xl" />;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Society office</p>
        <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Settings</h2>
        <p className="mt-1 text-[13px] text-[var(--muted)]">
          These values drive the payment form, reminders and receipts across the whole portal.
        </p>
      </div>

      {!isAdmin && (
        <div className="flex items-center gap-2 rounded-xl bg-[var(--warn-soft)] px-3 py-2.5 text-[12px] text-[var(--warn)]">
          <KeyRound className="size-4" /> Only an admin can change society settings.
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Maintenance" subtitle="Applies to every villa from the next payment" />
          <div className="grid gap-3 p-5 pt-4 sm:grid-cols-2">
            <Field
              label="Monthly maintenance (new rate)"
              error={errors.monthlyAmount}
              hint={`Currently ${inr(currentRate(form))} · older unpaid months keep their old rate`}
            >
              <Input
                type="number"
                value={form.monthlyAmount}
                disabled={!isAdmin}
                onChange={(e) => {
                  setDirty(true);
                  setForm({ ...form, monthlyAmount: Number(e.target.value) });
                }}
                className="font-mono"
              />
            </Field>
            <Field
              label="Rate applies from"
              hint="A month is always billed at the rate that was in force then"
            >
              <Input
                type="month"
                disabled={!isAdmin}
                value={rateFrom}
                onChange={(e) => {
                  setDirty(true);
                  setRateFrom(e.target.value);
                }}
                className="font-mono"
              />
            </Field>
            <Field
              label="Welcome message"
              className="sm:col-span-2"
              hint="Sent with the login details. Placeholders: {owner} {villa} {email} {password} {url} {society}"
            >
              <Textarea
                value={form.welcomeMessage ?? ""}
                disabled={!isAdmin}
                onChange={(e) => {
                  setDirty(true);
                  setForm({ ...form, welcomeMessage: e.target.value });
                }}
                className="min-h-32 font-mono text-[12px]"
              />
            </Field>
            <Field label="Support email" error={errors.supportEmail}>
              <Input
                value={form.supportEmail}
                disabled={!isAdmin}
                onChange={(e) => {
                  setDirty(true);
                  setForm({ ...form, supportEmail: e.target.value });
                }}
              />
            </Field>
            <Field label="Dues window starts" error={errors.dueWindowFrom}>
              <Input
                type="number"
                min={1}
                max={28}
                value={form.dueWindowFrom}
                disabled={!isAdmin}
                onChange={(e) => {
                  setDirty(true);
                  setForm({ ...form, dueWindowFrom: Number(e.target.value) });
                }}
              />
            </Field>
            <Field
              label="Extra four-wheeler charge (per month)"
              error={errors.parkingFee}
              hint="First four-wheeler is free; each extra one adds this to the villa's bill"
            >
              <Input
                type="number"
                min={0}
                max={20000}
                disabled={!isAdmin}
                value={form.parkingFee ?? 0}
                onChange={(e) => {
                  setDirty(true);
                  setForm({ ...form, parkingFee: Number(e.target.value) });
                }}
                className="font-mono"
              />
            </Field>
            <Field label="Dues window ends" error={errors.dueWindowTo} hint="Reminders go out after this day">
              <Input
                type="number"
                min={1}
                max={28}
                value={form.dueWindowTo}
                disabled={!isAdmin}
                onChange={(e) => {
                  setDirty(true);
                  setForm({ ...form, dueWindowTo: Number(e.target.value) });
                }}
              />
            </Field>
            <div className="sm:col-span-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]">
                <CalendarRange className="size-3" /> Maintenance rate history
              </p>
              <div className="space-y-1">
                {[...(form.rateHistory ?? [])]
                  .sort((a, b) => a.from.localeCompare(b.from))
                  .map((entry) => {
                    const live = rateForMonth(form, periodFromEntry(entry.from)) === entry.amount;
                    return (
                      <div key={entry.from} className="flex items-center justify-between text-[12px]">
                        <span className="font-mono text-[11.5px] text-[var(--muted)]">{entry.from}</span>
                        <span
                          className={cn(
                            "font-mono font-semibold",
                            live ? "text-[var(--ink)]" : "text-[var(--muted)] line-through",
                          )}
                        >
                          {inr(entry.amount)}
                        </span>
                      </div>
                    );
                  })}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-[var(--muted)]">
                Each change applies from its month onwards — pending months before a change keep the older rate, so
                nobody is back-charged.
              </p>
            </div>
          </div>
          <Divider />
          <div className="flex items-center justify-between gap-3 p-5">
            <div>
              <p className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink)]">
                <BellRing className="size-4 text-[var(--brand)]" /> Email reminders
              </p>
              <p className="mt-0.5 text-[11.5px] text-[var(--muted)]">
                Send the monthly reminder to villas that have not paid inside the dues window.
              </p>
            </div>
            <Switch
              checked={form.reminderEmails}
              disabled={!isAdmin}
              onCheckedChange={(value) => {
                setDirty(true);
                setForm({ ...form, reminderEmails: value });
              }}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="UPI collection" subtitle="Shown as QR code on the payment screen" />
          <div className="grid gap-3 p-5 pt-4">
            <Field label="UPI ID" error={errors.upiId} hint="The society's real collection handle — e.g. 9876543210@ybl or society@okhdfcbank">
              <Input
                value={form.upiId}
                disabled={!isAdmin}
                onChange={(e) => {
                  setDirty(true);
                  setForm({ ...form, upiId: e.target.value });
                }}
                className="font-mono"
              />
            </Field>
            <Field label="Payee name" error={errors.upiName}>
              <Input
                value={form.upiName}
                disabled={!isAdmin}
                onChange={(e) => {
                  setDirty(true);
                  setForm({ ...form, upiName: e.target.value });
                }}
              />
            </Field>
            <Field
              label="Reference prefix"
              error={errors.referencePrefix}
              hint={`Shown as the UPI note and on receipts — e.g. ${referencePreview(form.referencePrefix ?? "T")}`}
            >
              <Input
                value={form.referencePrefix ?? ""}
                disabled={!isAdmin}
                maxLength={4}
                onChange={(e) => {
                  setDirty(true);
                  setForm({ ...form, referencePrefix: e.target.value.toUpperCase() });
                }}
                className="font-mono"
              />
            </Field>
            <div className="rounded-xl bg-[var(--surface-2)] p-3 text-[11.5px] leading-relaxed text-[var(--muted)]">
              <p className="flex items-center gap-1.5 font-medium text-[var(--ink)]">
                <Building2 className="size-3.5" /> Online payments
              </p>
              <p className="mt-1">
                Razorpay is connected: when a villa pays by UPI, card or net banking, the months are marked paid the
                moment Razorpay confirms — no manual verification and no screenshots. The UPI ID above is kept as a
                fallback for reminder emails.
              </p>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Payment years"
            subtitle="Which years a villa can pay for. Closing a year that already has payments is blocked."
          />
          <div className="grid gap-3 p-5 pt-4">
            <div className="flex flex-wrap gap-2">
              {yearOptions.map((year) => {
                const on = chosenYears.includes(year);
                const locked = lockedYears.has(year);
                return (
                  <button
                    key={year}
                    type="button"
                    disabled={!isAdmin || (on && locked)}
                    onClick={() => toggleYear(year)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 font-mono text-[13px] font-semibold transition",
                      on
                        ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                        : "border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface-2)]",
                      !isAdmin && "opacity-60",
                    )}
                    title={locked ? "Payments already recorded in this year" : on ? "Open for payment" : "Closed"}
                  >
                    {year}
                    {on && locked && <Lock className="size-3" />}
                  </button>
                );
              })}
            </div>
            {errors.paymentYears && <p className="text-[12.5px] text-[var(--danger)]">{errors.paymentYears}</p>}
            <div className="rounded-xl bg-[var(--surface-2)] p-3 text-[11.5px] leading-relaxed text-[var(--muted)]">
              <p className="flex items-center gap-1.5 font-medium text-[var(--ink)]">
                <CalendarRange className="size-3.5" /> Now open: {chosenYears.join(", ")}
              </p>
              <p className="mt-1">
                Tap a dimmed year to open it — the next year is always available so villas can pay ahead. A year with a{" "}
                <Lock className="inline size-3" /> is protected: it already holds payments and can never be removed.
                Owners pay one year per transaction.
              </p>
            </div>
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button disabled={!isAdmin || !dirty} onClick={() => setConfirm(true)}>
          <Save className="size-4" /> Save settings
        </Button>
        <Link href="/admin/import">
          <Button variant="secondary">
            <Upload className="size-4" /> Import old records
          </Button>
        </Link>
        {DEMO_MODE && (
          <Button variant="ghost" onClick={() => setResetOpen(true)}>
            <DatabaseZap className="size-4" /> Reset preview data
          </Button>
        )}
      </div>

      <Card>
        <CardHeader
          title="Audit trail"
          subtitle="Every sensitive action, newest first"
          action={<Badge tone="muted">{audit.length}</Badge>}
        />
        <div className="p-3">
          {audit.length === 0 ? (
            <p className="flex items-center justify-center gap-2 py-8 text-[12.5px] text-[var(--muted)]">
              <ScrollText className="size-4" /> No audited actions yet.
            </p>
          ) : (
            <div className="max-h-72 space-y-1 overflow-y-auto">
              {audit.slice(0, 60).map((entry) => (
                <div key={entry.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-[12px] hover:bg-[var(--surface-2)]">
                  <span className="font-mono text-[10.5px] text-[var(--muted)]">{formatDate(entry.at, "full")}</span>
                  <span className="font-medium text-[var(--ink)]">{entry.action}</span>
                  <span className="truncate text-[var(--muted)]">{entry.target}</span>
                  <span className="ml-auto hidden text-[11px] text-[var(--muted)] sm:block">{entry.actorName}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent size="sm">
          <DialogHeader
            title="Apply these settings?"
            description="This changes how amounts and due dates are calculated for every villa, and is written to the audit log."
          />
          <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-[12.5px]">
            <Row label="Monthly amount" value={`${inr(form.monthlyAmount)} from ${rateFrom}`} />
            <Row label="UPI ID" value={form.upiId} />
            <Row label="Payment reference" value={referencePreview(form.referencePrefix ?? "T")} />
            <Row label="Dues window" value={`${form.dueWindowFrom} – ${form.dueWindowTo}`} />
            <Row label="Parking (per extra vehicle)" value={inr(form.parkingFee ?? 0)} />
            <Row label="Payment years" value={[...(form.paymentYears ?? [])].sort((a, b) => a - b).join(", ")} />
            <Row label="Reminders" value={form.reminderEmails ? "On" : "Off"} />
          </div>
          <div className="mt-4 flex gap-2">
            <Button variant="secondary" full onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button full loading={saving} onClick={save}>
              Confirm &amp; save
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent size="sm">
          <DialogHeader
            title="Reset preview data?"
            description="Clears local demo records and reseeds them from the spreadsheet snapshot. Only available in preview mode."
          />
          <div className="flex gap-2">
            <Button variant="secondary" full onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              full
              onClick={async () => {
                await backend?.resetDemoData?.();
                window.localStorage.removeItem("amrapali.portal.session.v1");
                toast.success("Preview data reset. Signing you out.");
                window.location.href = "/login";
              }}
            >
              Reset &amp; sign out
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[var(--muted)]">{label}</span>
      <span className="truncate font-medium text-[var(--ink)]">{value}</span>
    </div>
  );
}

/** Two sample references so the office sees exactly what owners will get. */
function referencePreview(prefix: string) {
  const one = paymentCode("25", [{ year: 2026, month: 12 }], prefix);
  const many = paymentCode("25", Array.from({ length: 12 }, (_, i) => ({ year: 2026, month: i + 1 })), prefix);
  return `${one} · ${many}`;
}

function periodFromEntry(from: string): { year: number; month: number } {
  const [year, month] = from.split("-").map(Number);
  return { year, month };
}
