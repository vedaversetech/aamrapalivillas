"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import QRCode from "qrcode";
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Loader2,
  Lock,
  QrCode,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { PeriodGrid } from "@/components/app/period-grid";
import {
  Badge,
  Button,
  Card,
  Divider,
  Field,
  Input,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader, NativeSelect } from "@/components/ui/overlays";
import { DEFAULT_SETTINGS, PAYMENT_MODES, defaultPaymentYears } from "@/lib/config";
import { billForPeriods, rateForMonth } from "@/lib/billing";
import { loadRazorpayCheckout } from "@/lib/razorpay-checkout";
import { formatDate, inr, monthKey, paymentCode, periodLabel, todayISO, villaSlug } from "@/lib/format";
import { yearGrid } from "@/lib/domain";
import { compressImage, fileToDataUrl } from "@/lib/image";
import { detectTransactionId } from "@/lib/ocr";
import { paymentDraftSchema, zodErrors } from "@/lib/validation";
import type { Payment, Period } from "@/lib/types";
import { AppError } from "@/lib/backend";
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
  const { user, backend } = useAuth();
  const { myPayments, payments, settings, addPayment, loading, isStaff } = useData();
  const params = useSearchParams();
  const router = useRouter();

  const rate = settings.monthlyAmount;
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [selected, setSelected] = useState<string[]>([]);
  const [amount, setAmount] = useState<number>(0);
  const [amountTouched, setAmountTouched] = useState(false);
  const [mode, setMode] = useState<(typeof PAYMENT_MODES)[number]>("UPI");
  const [paidOn, setPaidOn] = useState(todayISO());
  const [tid, setTid] = useState("");
  const [note, setNote] = useState("");
  const [proof, setProof] = useState<{ file: File; preview: string } | null>(null);
  const [ocrState, setOcrState] = useState<"idle" | "reading" | "found" | "missed">("idle");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<Payment | null>(null);
  const [qr, setQr] = useState<string>("");
  const [dragging, setDragging] = useState(false);
  const [paying, setPaying] = useState(false);
  const [online, setOnline] = useState<{ enabled: boolean; loading: boolean }>({ enabled: false, loading: true });
  const fileRef = useRef<HTMLInputElement>(null);

  /** Years the office has opened for payment (always includes next year). */
  const payableYears = useMemo(() => {
    const list = settings.paymentYears?.length ? settings.paymentYears : defaultPaymentYears();
    return [...new Set(list)].sort((a, b) => a - b);
  }, [settings.paymentYears]);

  const cells = useMemo(
    () =>
      yearGrid(myPayments, year, {
        monthlyAmount: rate,
        allowFuture: true,
        rateFor: (period) => rateForMonth(settings, period),
      }),
    [myPayments, year, rate, settings],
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

  useEffect(() => {
    if (!amountTouched) setAmount(bill.total);
  }, [bill.total, amountTouched]);

  // Is online payment available? Ask the server once — no keys in the bundle.
  useEffect(() => {
    let alive = true;
    fetch("/api/razorpay/config", { cache: "no-store" })
      .then((response) => response.json())
      .then((json) => {
        if (alive) setOnline({ enabled: Boolean(json?.enabled), loading: false });
      })
      .catch(() => {
        if (alive) setOnline({ enabled: false, loading: false });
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

  const upiLink = useMemo(() => {
    // UPI apps render "%20"-encoded values correctly but show a literal "+",
    // so every value is encoded with encodeURIComponent — never URLSearchParams.
    const note = (reference || "Maintenance").replace(/[^\w\s.,\-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 50);
    const fields: [string, string][] = [
      ["pa", settings.upiId],
      ["pn", settings.upiName],
      ["am", String(amount || 0)],
      ["cu", "INR"],
      ["tn", note],
    ];
    return `upi://pay?${fields.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&")}`;
  }, [settings.upiId, settings.upiName, amount, reference]);

  const upiLooksValid = /^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(settings.upiId.trim());
  const upiIsPlaceholder = settings.upiId.trim().toLowerCase() === DEFAULT_SETTINGS.upiId.toLowerCase();

  useEffect(() => {
    if (!amount) return;
    QRCode.toDataURL(upiLink, { margin: 1, width: 260, color: { dark: "#14211b", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, [upiLink, amount]);

  /**
   * One payment = one year. Adding a month from another year would make the
   * receipt ambiguous, so we ask the owner to finish this year first.
   */
  /**
   * One payment = one year. Adding a month from another year would make the
   * receipt ambiguous, so we ask the owner to finish this year first.
   */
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

  const onFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      if (!/^image\/(jpeg|png|jpg|webp)$/.test(file.type)) {
        toast.error("Upload a JPG or PNG screenshot of the payment.");
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        toast.error("Image is larger than 8 MB. Please upload a smaller screenshot.");
        return;
      }
      const compressed = await compressImage(file);
      const preview = await fileToDataUrl(compressed);
      setProof({ file: compressed, preview });
      setOcrState("reading");
      const detected = await detectTransactionId(preview);
      if (detected) {
        setTid(detected);
        setOcrState("found");
        toast.success(`Transaction ID ${detected} read from the screenshot`);
      } else {
        setOcrState("missed");
      }
    },
    [],
  );

  const validate = () => {
    const parsed = paymentDraftSchema.safeParse({ periods, amount, paidOn, mode, tid, note });
    const next = parsed.success ? {} : zodErrors(parsed.error);
    if (!proof) next.proof = "Payment proof is required";
    if (!parsed.success && parsed.error.issues.some((i) => i.path[0] === "periods")) {
      next.periods = "Select at least one month";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    if (!user || !validate()) {
      if (!proof) toast.error("Attach a payment screenshot to continue.");
      return;
    }
    const normalizedTid = tid.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    const duplicateTid = payments.find(
      (payment) => payment.status !== "rejected" && payment.tid.replace(/[^a-zA-Z0-9]/g, "").toUpperCase() === normalizedTid,
    );
    if (duplicateTid) {
      toast.error("This transaction ID is already recorded. Please check your receipts.");
      return;
    }
    const clash = myPayments.find(
      (payment) =>
        payment.kind === "maintenance" &&
        payment.status !== "rejected" &&
        payment.periods.some((p) => periods.some((q) => p.year === q.year && p.month === q.month)),
    );
    if (clash) {
      toast.error(`A payment for ${periodLabel(clash.periods[0])} already exists.`);
      return;
    }
    if (!backend || !proof) return;

    setSubmitting(true);
    try {
      const path = `proofs/${villaSlug(user.villa)}/${normalizedTid}-${Date.now()}.jpg`;
      const uploaded = await backend.uploadProof(proof.file, path);
      const payment = await addPayment({
        villa: user.villa,
        ownerName: user.ownerName,
        email: user.email,
        kind: "maintenance",
        periods,
        amount,
        paidOn,
        mode,
        tid: normalizedTid,
        note: note || undefined,
        proofUrl: uploaded.url,
        proofPath: uploaded.path,
      });
      setSuccess(payment);
      toast.success("Payment recorded. The office will verify it shortly.");
    } catch (error) {
      if (error instanceof AppError) toast.error(error.message);
      else toast.error("Could not submit the payment. Check your connection and retry.");
    } finally {
      setSubmitting(false);
    }
  };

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
        throw new Error("Could not load the payment window. Check your connection and retry.");
      }

      const order = json.data as {
        orderId: string;
        amount: number;
        currency: string;
        keyId: string;
        reference: string;
      };

      const checkout = new RazorpayCheckout({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: settings.societyName,
        description: order.reference,
        prefill: { name: user?.ownerName ?? "", email: user?.email ?? "", contact: user?.mobiles?.[0] ?? "" },
        notes: { reference: order.reference },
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
            setSuccess(verified.data as Payment);
            setSelected([]);
            toast.success("Payment successful — your receipt is ready.");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Payment was captured but the receipt failed. Contact the office.");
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

  const years = payableYears;
  const selectedCount = selected.length;
  const suggested = bill.total;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Villa {user?.villa}</p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">
            {online.enabled ? "Pay maintenance" : "Record a maintenance payment"}
          </h2>
          <p className="mt-1 max-w-[52ch] text-[13px] text-[var(--muted)]">
            {online.enabled
              ? "Pick the months and pay with UPI, card or net banking. The portal records it and emails your receipt the moment Razorpay confirms."
              : "Paid by UPI, IMPS, NEFT or cheque? Select the months, attach the screenshot and we will keep the receipt."}
          </p>
        </div>
        <Link href="/payments">
          <Button variant="ghost" size="sm">
            <ChevronLeft className="size-4" /> Payment history
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr] lg:items-start">
        <div className="space-y-4">
          {/* Step 1 — months */}
          <Card className="p-5">
            <StepTitle
              index={1}
              title="Choose the months"
              hint={
                bill.parking > 0
                  ? `${inr(bill.perMonth)} / month`
                  : `${inr(rateForMonth(settings, { year, month: 12 }))} per month`
              }
            />
            <div className="mt-4 flex items-center justify-between">
              <div className="flex items-center gap-1">
                {years.map((y) => (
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
            {errors.periods && <p className="mt-2 text-[12.5px] text-[var(--danger)]">{errors.periods}</p>}
            {cells.every((cell) => cell.state !== "due") && (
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
              <ShieldCheck className="size-3.5" /> Months already paid are locked, and one payment covers a single
              year.
            </p>
          </Card>

          {online.enabled ? (
            <Card className="p-5">
              <StepTitle index={2} title="Pay securely" hint="UPI · card · net banking" />
              <div className="mt-4 rounded-xl border border-[var(--brand)]/25 bg-[var(--brand-soft)] p-4">
                <p className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--brand-strong)]">
                  <Sparkles className="size-4" /> Nothing else to fill in
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--ink-soft)]">
                  Razorpay takes the payment and tells the portal the moment it succeeds — your months are marked
                  paid automatically, with a receipt and email. No screenshot, no UTR, no waiting for the office.
                </p>
                <ul className="mt-3 grid gap-1.5 text-[12px] text-[var(--ink-soft)] sm:grid-cols-2">
                  {["UPI · cards · net banking", "Receipt emailed instantly", "Verified automatically", "Safe, PCI-DSS compliant"].map((item) => (
                    <li key={item} className="flex items-center gap-1.5">
                      <Check className="size-3.5 text-[var(--brand)]" /> {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-3 space-y-1.5 rounded-xl border border-[var(--border)] p-3 text-[12.5px]">
                <Row label="Months selected" value={String(bill.months)} />
                <Row label="Maintenance" value={inr(bill.maintenanceTotal)} />
                {bill.parking > 0 && <Row label="Extra vehicle parking" value={`${inr(bill.parking)} × ${bill.months}`} />}
                {bill.months > 1 && bill.lines[0]?.maintenance !== bill.lines[bill.months - 1]?.maintenance && (
                  <p className="text-[11px] leading-relaxed text-[var(--muted)]">
                    These months span a rate change, so each one is charged at the rate that applied then.
                  </p>
                )}
                <Divider className="my-1 border-dashed" />
                <div className="flex items-center justify-between">
                  <span className="text-[var(--muted)]">Payable now</span>
                  <span className="font-mono text-[18px] font-bold text-[var(--ink)]">{inr(bill.total)}</span>
                </div>
              </div>
            </Card>
          ) : (
            <>
          {/* Step 2 — transaction */}
          <Card className="p-5">
            <StepTitle index={2} title="Payment details" hint="Match these with your bank statement" />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Amount paid" error={errors.amount} hint={selectedCount ? `Suggested ${inr(suggested)}` : undefined}>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] text-[var(--muted)]">
                    ₹
                  </span>
                  <Input
                    type="number"
                    min={100}
                    max={200000}
                    value={amount || ""}
                    onChange={(e) => {
                      setAmountTouched(true);
                      setAmount(Number(e.target.value));
                    }}
                    className="pl-8 font-mono"
                    inputMode="numeric"
                  />
                </div>
              </Field>
              <Field label="Payment date" error={errors.paidOn}>
                <Input type="date" max={todayISO()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
              </Field>
              <Field label="Payment mode" error={errors.mode}>
                <NativeSelect value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
                  {PAYMENT_MODES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field
                label="Transaction ID / UTR"
                error={errors.tid}
                hint={
                  ocrState === "reading"
                    ? "Reading your screenshot…"
                    : ocrState === "found"
                      ? "Filled from your screenshot — please verify."
                      : "12-digit UTR or reference number"
                }
              >
                <div className="relative">
                  <Input
                    value={tid}
                    onChange={(e) => setTid(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                    placeholder="e.g. 670573033071"
                    className="pr-10 font-mono tracking-wide"
                    maxLength={24}
                  />
                  {ocrState === "reading" ? (
                    <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-[var(--brand)]" />
                  ) : ocrState === "found" ? (
                    <BadgeCheck className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[var(--success)]" />
                  ) : (
                    <ScanLine className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
                  )}
                </div>
              </Field>
              <Field label="Note (optional)" className="sm:col-span-2" error={errors.note}>
                <Textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Anything the office should know — e.g. part payment, paid for a relative."
                  maxLength={280}
                  className="min-h-20"
                />
              </Field>
            </div>
          </Card>

          {/* Step 3 — proof */}
          <Card className="p-5">
            <StepTitle index={3} title="Attach payment proof" hint="JPG or PNG, up to 8 MB" />
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void onFile(e.dataTransfer.files[0]);
              }}
              className={cn(
                "mt-4 rounded-xl border-2 border-dashed p-4 transition",
                dragging ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-[var(--border-strong)]",
                errors.proof && "border-[var(--danger)]",
              )}
            >
              {proof ? (
                <div className="flex items-start gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={proof.preview}
                    alt="Payment proof preview"
                    className="h-24 w-24 rounded-lg border border-[var(--border)] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-[var(--ink)]">{proof.file.name}</p>
                    <p className="text-[11.5px] text-[var(--muted)]">
                      {(proof.file.size / 1024).toFixed(0)} KB · compressed for upload
                    </p>
                    {ocrState === "missed" && (
                      <p className="mt-1 flex items-center gap-1 text-[11.5px] text-[var(--warn)]">
                        <AlertTriangle className="size-3" /> Could not read a transaction ID — please type it.
                      </p>
                    )}
                    <div className="mt-2 flex gap-2">
                      <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
                        Replace
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setProof(null);
                          setOcrState("idle");
                        }}
                      >
                        <X className="size-3.5" /> Remove
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex w-full flex-col items-center gap-1.5 py-4 text-center"
                >
                  <span className="grid size-11 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
                    <Upload className="size-5" />
                  </span>
                  <span className="text-[13px] font-medium text-[var(--ink)]">Tap to upload or drop the screenshot</span>
                  <span className="text-[11.5px] text-[var(--muted)]">
                    We auto-read the transaction ID wherever possible
                  </span>
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void onFile(e.target.files?.[0])}
              />
            </div>
            {errors.proof && <p className="mt-2 text-[12.5px] text-[var(--danger)]">{errors.proof}</p>}
          </Card>
            </>
          )}
        </div>

        {/* Receipt-style summary */}
        <div className="lg:sticky lg:top-20">
          <Card className="overflow-hidden">
            <div className="relative bg-[var(--receipt)] p-5">
              <div className="pointer-events-none absolute -right-10 -top-12 size-32 rounded-full bg-[var(--gold)] opacity-10" />
              <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[var(--muted)]">Payment summary</p>
              <h3 className="mt-1 text-[16px] font-semibold tracking-tight text-[var(--ink)]">
                {settings.societyName}
              </h3>
              <div className="mt-4 space-y-2 text-[12.5px]">
                <Row label="Villa" value={user?.villa ?? "—"} mono />
                <Row label="Owner" value={user?.ownerName ?? "—"} />
                <Row label="Mode" value={mode} />
                <Row label="Date" value={formatDate(paidOn)} />
                {periods.length > 0 && <Row label="Reference" value={reference} mono />}
              </div>
              <Divider className="my-4 border-dashed" />
              <div className="space-y-1.5">
                {periods.length === 0 ? (
                  <p className="text-[12.5px] text-[var(--muted)]">Select months to build the receipt.</p>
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
                <span className="font-mono text-[26px] font-bold leading-none text-[var(--ink)]">
                  {inr(online.enabled ? bill.total : amount || 0)}
                </span>
              </div>
              {amount !== suggested && selectedCount > 0 && (
                <p className="mt-1 text-right text-[11px] text-[var(--muted)]">
                  Suggested {inr(suggested)} for {selectedCount} month{selectedCount > 1 ? "s" : ""}
                </p>
              )}
            </div>

            {!online.enabled && (
            <div className="border-t border-dashed border-[var(--border-strong)] p-5">
              <p className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ink)]">
                <QrCode className="size-4 text-[var(--brand)]" /> Pay by UPI
              </p>
              {!amount ? (
                <p className="rounded-lg bg-[var(--surface-2)] px-3 py-3 text-[12px] text-[var(--muted)]">
                  Select the months you are paying — the QR builds itself with the exact amount.
                </p>
              ) : !qr ? (
                <Skeleton className="size-28" />
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={qr} alt="UPI QR code" className="size-28 rounded-lg border border-[var(--border)] bg-white p-1" />
                    <div className="min-w-0 text-[11.5px] text-[var(--muted)]">
                      <p>Scan with GPay, PhonePe or Paytm.</p>
                      <p className="mt-1 truncate font-mono text-[11px] text-[var(--ink)]">{settings.upiId}</p>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(settings.upiId);
                          toast.success("UPI ID copied");
                        }}
                        className="mt-1 flex items-center gap-1 font-medium text-[var(--brand)]"
                      >
                        <Copy className="size-3" /> Copy UPI ID
                      </button>
                      <a
                        href={upiLink}
                        className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[var(--brand-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--brand-strong)] lg:hidden"
                      >
                        <Smartphone className="size-3" /> Open UPI app
                      </a>
                    </div>
                  </div>
                  {!upiLooksValid || upiIsPlaceholder ? (
                    <div className="mt-3 flex gap-2 rounded-lg border border-[var(--warn)]/35 bg-[var(--warn-soft)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--warn)]">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                      <span>
                        {upiIsPlaceholder
                          ? "This is the sample UPI ID, not a real one — your UPI app will say “Invalid QR code”."
                          : "This UPI ID does not look valid, so the QR code will be rejected."}{" "}
                        {isStaff ? (
                          <Link href="/admin/settings" className="font-semibold underline">
                            Set the society’s real UPI ID
                          </Link>
                        ) : (
                          "Ask the society office to set the society’s real UPI ID."
                        )}
                      </span>
                    </div>
                  ) : null}
                </>
              )}
            </div>
            )}

            <div className="border-t border-[var(--border)] p-4">
              {online.enabled ? (
                <>
                  <Button full size="lg" loading={paying} onClick={payOnline} disabled={!periods.length}>
                    {!paying && <CreditCard className="size-4" />} Pay {inr(bill.total)} securely
                  </Button>
                  <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-[var(--muted)]">
                    <Lock className="size-3" /> Razorpay · receipt emailed to
                    <span className="font-medium text-[var(--ink)]">{user?.email}</span>
                  </p>
                </>
              ) : (
                <>
                  <Button full size="lg" loading={submitting} onClick={submit}>
                    {!submitting && <Check className="size-4" />} Submit payment record
                  </Button>
                  <p className="mt-2 text-center text-[11px] leading-relaxed text-[var(--muted)]">
                    Entry goes to the office for verification. A confirmation reaches
                    <span className="font-medium text-[var(--ink)]"> {user?.email}</span>.
                  </p>
                </>
              )}
            </div>
          </Card>
        </div>
      </div>

      <Dialog open={!!success} onOpenChange={(open) => !open && setSuccess(null)}>
        <DialogContent size="sm">
          {success && (
            <>
              <DialogHeader
                title={success.status === "verified" ? "Payment successful" : "Payment recorded"}
                description={
                  success.status === "verified"
                    ? "Money received, months marked paid and your receipt is ready."
                    : "Your entry is queued for verification by the society office."
                }
              />
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--receipt)] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--muted)]">Receipt</span>
                  <Badge tone={success.status === "verified" ? "success" : "warn"}>
                  {success.status === "verified" ? "Paid" : "In review"}
                </Badge>
                </div>
                <p className="font-mono text-[22px] font-bold text-[var(--ink)]">{inr(success.amount)}</p>
                <p className="mt-1 text-[12.5px] text-[var(--muted)]">
                  {success.periods.map((p) => periodLabel(p)).join(", ")}
                </p>
                <Divider className="my-3 border-dashed" />
                <div className="space-y-1.5 text-[12px]">
                  <Row label="Villa" value={success.villa} mono />
                  <Row label="Transaction" value={success.tid} mono />
                  <Row label="Paid on" value={formatDate(success.paidOn)} />
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <Button variant="secondary" full onClick={() => setSuccess(null)}>
                  Record another
                </Button>
                <Button full onClick={() => router.push(`/payments?focus=${success.id}`)}>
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
