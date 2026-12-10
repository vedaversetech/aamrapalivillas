"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Landmark,
  Lock,
  MailCheck,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { PeriodGrid } from "@/components/app/period-grid";
import { Badge, Button, Card, Divider, Skeleton } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/overlays";
import { STAFF_ROLES, defaultPaymentYears } from "@/lib/config";
import { billForPeriods, rateForMonth } from "@/lib/billing";
import { loadRazorpayCheckout } from "@/lib/razorpay-checkout";
import { formatDate, inr, monthKey, paymentCode, periodLabel } from "@/lib/format";
import { yearGrid } from "@/lib/domain";
import type { Payment, Period } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function PayPage() {
  return (
    <Suspense fallback={<PaySkeleton />}>
      <PayFlow />
    </Suspense>
  );
}

function PaySkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
      <div className="space-y-4">
        <Skeleton className="h-6 w-48" />
        <Card className="p-5">
          <Skeleton className="mb-4 h-4 w-32" />
          <div className="grid grid-cols-6 gap-2">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <Skeleton className="mb-3 h-4 w-40" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="mt-3 h-11 w-full" />
        </Card>
      </div>
      <Skeleton className="h-80" />
    </div>
  );
}

function PayFlow() {
  const { user } = useAuth();
  const { myPayments, settings, loading } = useData();
  const params = useSearchParams();
  const router = useRouter();

  const [year, setYear] = useState(() => new Date().getFullYear());
  const [selected, setSelected] = useState<string[]>([]);
  const [paying, setPaying] = useState(false);
  const [success, setSuccess] = useState<Payment | null>(null);
  const [online, setOnline] = useState({ enabled: false, testMode: false, loading: true });

  const isStaff = !!user && STAFF_ROLES.includes(user.role);

  /** Years the office has opened for payment (always includes next year). */
  const payableYears = useMemo(() => {
    const list = settings.paymentYears?.length ? settings.paymentYears : defaultPaymentYears();
    return [...new Set(list)].sort((a, b) => a - b);
  }, [settings.paymentYears]);

  const cells = useMemo(
    () =>
      yearGrid(myPayments, year, {
        monthlyAmount: settings.monthlyAmount,
        allowFuture: true,
        rateFor: (period) => rateForMonth(settings, period),
      }),
    [myPayments, year, settings],
  );

  const periods = useMemo<Period[]>(
    () =>
      selected
        .map((key) => {
          const [y, m] = key.split("-").map(Number);
          return { year: y, month: m };
        })
        .sort((a, b) => a.year - b.year || a.month - b.month),
    [selected],
  );

  useEffect(() => {
    if (!payableYears.includes(year)) setYear(payableYears[payableYears.length - 1]);
  }, [payableYears, year]);

  useEffect(() => {
    const preset = params.get("periods");
    if (!preset) return;
    const keys = preset
      .split(",")
      .map((value) => value.trim())
      .filter((value) => /^\d{4}-\d{2}$/.test(value));
    if (!keys.length) return;
    setSelected(keys);
    setYear(Number(keys[0].slice(0, 4)));
  }, [params]);

  const bill = useMemo(
    () => billForPeriods(settings, user?.extraVehicles ?? 0, periods),
    [settings, user?.extraVehicles, periods],
  );

  // Does the server have Razorpay keys? The answer never carries the keys.
  useEffect(() => {
    let alive = true;
    fetch("/api/razorpay/config", { cache: "no-store" })
      .then((response) => response.json())
      .then((json) => {
        if (alive) setOnline({ enabled: Boolean(json?.enabled), testMode: Boolean(json?.testMode), loading: false });
      })
      .catch(() => {
        if (alive) setOnline({ enabled: false, testMode: false, loading: false });
      });
    return () => {
      alive = false;
    };
  }, []);

  // Office reference shown to the payer, e.g. "T 25 D 2026" or "T 25 JFMAMJJASOND 2026".
  const reference = useMemo(
    () => paymentCode(user?.villa ?? "", periods, settings.referencePrefix ?? "T"),
    [user?.villa, periods, settings.referencePrefix],
  );

  /** One payment = one year, so the receipt always maps to one ledger year. */
  const toggle = useCallback(
    (key: string) => {
      if (selected.includes(key)) {
        setSelected(selected.filter((value) => value !== key));
        return;
      }
      const [nextYear] = key.split("-");
      const otherYear = selected.find((value) => value.split("-")[0] !== nextYear);
      if (otherYear) {
        toast.error(
          `Payments cover one year at a time. Clear ${otherYear.split("-")[0]} first, or pay for ${nextYear} separately.`,
        );
        return;
      }
      setSelected([...selected, key]);
    },
    [selected],
  );

  const payOnline = async () => {
    if (!periods.length) {
      toast.error("Select at least one month to pay.");
      return;
    }
    setPaying(true);
    try {
      const response = await fetch("/api/razorpay/order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ periods }),
      });
      const json = await response.json();
      if (!response.ok || !json?.ok) throw new Error(json?.error ?? "Could not start the payment.");

      const loaded = await loadRazorpayCheckout();
      const RazorpayCheckout = window.Razorpay;
      if (!loaded || !RazorpayCheckout) {
        throw new Error("Could not open the payment window. Check your connection and try again.");
      }

      const order = json.data as { orderId: string; amount: number; currency: string; keyId: string; reference: string };

      const checkout = new RazorpayCheckout({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: settings.societyName,
        description: order.reference,
        prefill: { name: user?.ownerName ?? "", email: user?.email ?? "", contact: user?.mobiles?.[0] ?? "" },
        notes: { reference: order.reference, villa: user?.villa ?? "" },
        theme: { color: "#0d7a4b" },
        modal: {
          ondismiss: () => {
            setPaying(false);
            toast.message("Payment cancelled. Nothing has been charged.");
          },
        },
        handler: async (result: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
          try {
            const verify = await fetch("/api/razorpay/verify", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                orderId: result.razorpay_order_id,
                paymentId: result.razorpay_payment_id,
                signature: result.razorpay_signature,
                periods,
              }),
            });
            const verified = await verify.json();
            if (!verify.ok || !verified?.ok) throw new Error(verified?.error ?? "Could not confirm the payment.");
            setSelected([]);
            setSuccess(verified.data as Payment);
            toast.success("Payment successful — your receipt is ready.");
          } catch (error) {
            toast.error(
              error instanceof Error
                ? error.message
                : "The payment went through but the receipt failed. Please contact the office with your payment ID.",
            );
          } finally {
            setPaying(false);
          }
        },
      });

      checkout.on("payment.failed", (failure: { error?: { description?: string } }) => {
        setPaying(false);
        toast.error(failure?.error?.description ?? "The payment failed. No money was taken.");
      });

      checkout.open();
    } catch (error) {
      setPaying(false);
      toast.error(error instanceof Error ? error.message : "Could not start the payment.");
    }
  };

  if (loading) return <PaySkeleton />;

  const selectedCount = selected.length;
  const nothingDueThisYear = cells.every((cell) => cell.state !== "due");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Villa {user?.villa}</p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Pay maintenance</h2>
          <p className="mt-1 max-w-[54ch] text-[13px] text-[var(--muted)]">
            Pick the months — past dues included — and pay by UPI, card or net banking. The moment Razorpay confirms,
            the portal marks them paid and emails your receipt. No screenshot, no UTR, no waiting.
          </p>
        </div>
        <Link href="/payments">
          <Button variant="ghost" size="sm">
            <ChevronLeft className="size-4" /> Payment history
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr] lg:items-start">
        <div className="space-y-4">
          {/* Step 1 — months */}
          <Card className="p-5">
            <StepTitle
              index={1}
              title="Choose the months"
              hint={bill.parking > 0 ? `${inr(bill.perMonth)} / month` : `${inr(rateForMonth(settings, { year, month: 12 }))} per month`}
            />
            <div className="mt-4 flex items-center justify-between">
              <div className="flex items-center gap-1">
                {payableYears.map((y) => (
                  <button
                    key={y}
                    onClick={() => setYear(y)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-[12.5px] font-semibold transition",
                      y === year
                        ? "bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                        : "text-[var(--muted)] hover:bg-[var(--surface-2)]",
                    )}
                  >
                    {y}
                  </button>
                ))}
              </div>
              {selectedCount > 0 && (
                <button
                  onClick={() => setSelected([])}
                  className="text-[12px] font-medium text-[var(--muted)] hover:text-[var(--ink)]"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="mt-3">
              <PeriodGrid cells={cells} selected={selected} onToggle={toggle} />
            </div>
            {nothingDueThisYear && (
              <p className="mt-2 rounded-lg bg-[var(--success-soft)] px-3 py-2 text-[12px] text-[var(--success)]">
                Every month of {year} is already settled. Switch the year or open My payments for receipts.
              </p>
            )}
            {bill.parking > 0 && (
              <p className="mt-2 rounded-lg bg-[var(--gold-soft)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--gold-strong)]">
                Includes {inr(bill.parking)}/month parking for {bill.extraVehicles} extra four-wheeler
                {bill.extraVehicles > 1 ? "s" : ""} (the first one is free).
              </p>
            )}
            <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-[var(--muted)]">
              <ShieldCheck className="size-3.5" /> Months already paid are locked, and one payment covers a single year.
            </p>
          </Card>

          {/* Step 2 — what the gateway does */}
          <Card className="p-5">
            <StepTitle index={2} title="Pay securely" hint="Powered by Razorpay" />
            <div className="mt-4 rounded-xl border border-[var(--brand)]/25 bg-[var(--brand-soft)] p-4">
              <p className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--brand-strong)]">
                <Sparkles className="size-4" /> Nothing to fill in, nothing to upload
              </p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--ink-soft)]">
                Razorpay collects the money and tells the portal the moment it succeeds, so your months are marked paid
                automatically and the receipt is generated for you.
              </p>
            </div>

            <ol className="mt-4 space-y-3">
              {[
                {
                  icon: CreditCard,
                  title: "Pay in the checkout",
                  body: "UPI, debit/credit card, net banking or wallet — pick whatever you already use.",
                },
                {
                  icon: Wallet,
                  title: "The portal records it instantly",
                  body: "Your ledger updates the second the payment is captured, for you and for the office.",
                },
                {
                  icon: MailCheck,
                  title: "Receipt and email follow",
                  body: "A numbered receipt is created and emailed, and stays available in My payments.",
                },
              ].map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--surface-2)] text-[var(--brand)]">
                    <Icon className="size-4" />
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold text-[var(--ink)]">{title}</p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--muted)]">{body}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-[var(--surface-2)] px-3 py-2.5 text-[11px] text-[var(--muted)]">
              <span className="flex items-center gap-1">
                <Smartphone className="size-3" /> UPI
              </span>
              <span className="flex items-center gap-1">
                <CreditCard className="size-3" /> Cards
              </span>
              <span className="flex items-center gap-1">
                <Landmark className="size-3" /> Net banking
              </span>
              <span className="flex items-center gap-1">
                <Lock className="size-3" /> PCI-DSS secured
              </span>
            </div>

            {isStaff && (
              <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--muted)]">
                Received cash or a cheque? Record it from{" "}
                <Link href="/admin/payments" className="font-medium text-[var(--brand-strong)] underline-offset-2 hover:underline">
                  Society office → Payments
                </Link>
                .
              </p>
            )}
          </Card>
        </div>

        {/* Receipt-style summary */}
        <div className="lg:sticky lg:top-20">
          <Card className="overflow-hidden">
            <div className="relative bg-[var(--receipt)] p-5">
              <div className="pointer-events-none absolute -right-10 -top-12 size-32 rounded-full bg-[var(--gold)] opacity-10" />
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[var(--muted)]">Payment summary</p>
                  <h3 className="mt-1 text-[16px] font-semibold tracking-tight text-[var(--ink)]">
                    {settings.societyName}
                  </h3>
                </div>
                {online.enabled && online.testMode && <Badge tone="warn">Test mode</Badge>}
              </div>

              <div className="mt-4 space-y-2 text-[12.5px]">
                <Row label="Villa" value={user?.villa ?? "—"} mono />
                <Row label="Owner" value={user?.ownerName ?? "—"} />
                {periods.length > 0 && <Row label="Reference" value={reference} mono />}
              </div>

              <Divider className="my-4 border-dashed" />
              <div className="space-y-1.5">
                {periods.length === 0 ? (
                  <p className="text-[12.5px] text-[var(--muted)]">Select the months you are paying — the amount builds itself.</p>
                ) : (
                  bill.lines.map((line) => (
                    <div key={monthKey(line)} className="flex items-center justify-between text-[12.5px]">
                      <span className="text-[var(--muted)]">
                        {periodLabel(line, false)}
                        {line.parking > 0 && (
                          <span className="ml-1 text-[10.5px] text-[var(--gold-strong)]">+ {inr(line.parking)} parking</span>
                        )}
                      </span>
                      <span className="font-mono text-[var(--ink)]">{inr(line.total)}</span>
                    </div>
                  ))
                )}
              </div>
              <Divider className="my-4 border-dashed" />
              <div className="flex items-end justify-between">
                <span className="text-[12px] uppercase tracking-[0.12em] text-[var(--muted)]">Total</span>
                <span className="font-mono text-[26px] font-bold leading-none text-[var(--ink)]">{inr(bill.total)}</span>
              </div>
              {selectedCount > 0 && (
                <p className="mt-1 text-right text-[11px] text-[var(--muted)]">
                  {selectedCount} month{selectedCount > 1 ? "s" : ""}
                  {bill.parkingTotal > 0 ? ` · incl. ${inr(bill.parkingTotal)} parking` : ""}
                </p>
              )}
            </div>

            <div className="border-t border-[var(--border)] p-4">
              {online.loading ? (
                <Skeleton className="h-12 rounded-xl" />
              ) : online.enabled ? (
                <>
                  <Button full size="lg" loading={paying} disabled={!periods.length} onClick={payOnline}>
                    {!paying && <Lock className="size-4" />} Pay {inr(bill.total)} securely
                  </Button>
                  <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-[var(--muted)]">
                    <MailCheck className="size-3" /> Receipt emailed to
                    <span className="font-medium text-[var(--ink)]">{user?.email}</span>
                  </p>
                  <p className="mt-1 text-center text-[10.5px] text-[var(--muted)]">
                    Payments processed by Razorpay. The society never sees your card details.
                  </p>
                </>
              ) : (
                <div className="rounded-xl border border-[var(--warn)]/35 bg-[var(--warn-soft)] px-3 py-3">
                  <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--warn)]">
                    <AlertTriangle className="size-3.5" /> Online payment is not live yet
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--warn)]">
                    {isStaff ? (
                      <>
                        Add <span className="font-mono">RAZORPAY_KEY_ID</span> and{" "}
                        <span className="font-mono">RAZORPAY_KEY_SECRET</span> to the server, then reload this page.
                      </>
                    ) : (
                      <>
                        The society is still finishing the gateway setup. Until then, pay at the office or by UPI and the
                        office will record it for you.
                      </>
                    )}
                  </p>
                  {isStaff ? (
                    <Link href="/admin/settings" className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--warn)] underline">
                      Open settings <ChevronRight className="size-3" />
                    </Link>
                  ) : (
                    <p className="mt-2 text-[11.5px] text-[var(--warn)]">
                      Questions? Write to <span className="font-semibold">{settings.supportEmail}</span>
                    </p>
                  )}
                </div>
              )}
            </div>
          </Card>

          {selectedCount === 0 && online.enabled && (
            <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11.5px] text-[var(--muted)]">
              <Ban className="size-3" /> Pick at least one month to enable the payment button.
            </p>
          )}
        </div>
      </div>

      <Dialog open={!!success} onOpenChange={(open) => !open && setSuccess(null)}>
        <DialogContent size="sm">
          {success && (
            <>
              <DialogHeader
                title="Payment successful"
                description="Money received, months marked paid, and your receipt is ready."
              />
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--receipt)] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--muted)]">Receipt</span>
                  <Badge tone="success">
                    <Check className="size-3" /> Paid
                  </Badge>
                </div>
                <p className="font-mono text-[22px] font-bold text-[var(--ink)]">{inr(success.amount)}</p>
                <p className="mt-1 text-[12.5px] text-[var(--muted)]">
                  {success.periods.map((p) => periodLabel(p)).join(", ")}
                </p>
                <Divider className="my-3 border-dashed" />
                <div className="space-y-1.5 text-[12px]">
                  <Row label="Villa" value={success.villa} mono />
                  <Row label="Payment ID" value={success.tid} mono />
                  <Row label="Paid on" value={formatDate(success.paidOn)} />
                </div>
              </div>
              <p className="mt-3 text-center text-[11.5px] text-[var(--muted)]">
                A copy has been emailed to <span className="font-medium text-[var(--ink)]">{success.email}</span>.
              </p>
              <div className="mt-4 flex gap-2">
                <Button variant="secondary" full onClick={() => setSuccess(null)}>
                  Done
                </Button>
                <Button full onClick={() => router.push(`/receipt/${success.id}`)}>
                  View receipt <ChevronRight className="size-4" />
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StepTitle({ index, title, hint }: { index: number; title: string; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <span className="grid size-6 place-items-center rounded-full bg-[var(--brand)] font-mono text-[11px] font-bold text-white">
          {index}
        </span>
        <h3 className="text-[14px] font-semibold tracking-tight text-[var(--ink)]">{title}</h3>
      </div>
      {hint && <span className="hidden text-[11.5px] text-[var(--muted)] sm:block">{hint}</span>}
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[var(--muted)]">{label}</span>
      <span className={cn("truncate text-right text-[var(--ink)]", mono && "font-mono")}>{value}</span>
    </div>
  );
}
