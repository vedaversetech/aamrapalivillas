"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Button, Field, Input } from "@/components/ui/primitives";
import { ReceiptPaper } from "@/components/auth/receipt-paper";
import { Logo } from "@/components/brand/logo";
import { DEMO_MODE, SOCIETY } from "@/lib/config";
import { emailSchema, zodErrors } from "@/lib/validation";

function ForgotForm() {
  const { backend } = useAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError(zodErrors(parsed.error).form ?? Object.values(zodErrors(parsed.error))[0]);
      return;
    }
    setError(undefined);
    setLoading(true);
    try {
      await backend?.requestPasswordReset(parsed.data);
      setSent(true);
    } catch {
      toast.error("Could not send the reset email. Check the address and try again.");
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <div className="py-6 text-center">
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-[var(--success-soft)] text-[var(--success)]">
          <MailCheck className="size-6" />
        </div>
        <h2 className="text-[18px] font-semibold text-[var(--ink)]">Check your inbox</h2>
        <p className="mx-auto mt-2 max-w-[34ch] text-[13px] leading-relaxed text-[var(--muted)]">
          If <span className="font-medium text-[var(--ink)]">{email}</span> belongs to a villa account, a password
          reset link is on its way. The link expires in 1 hour.
        </p>
        {DEMO_MODE && (
          <p className="mt-3 rounded-lg bg-[var(--warn-soft)] px-3 py-2 text-[11.5px] text-[var(--warn)]">
            Preview mode: emails are not actually sent. Use the demo password shown on the sign-in page.
          </p>
        )}
        <Link href="/login" className="mt-5 inline-block">
          <Button variant="secondary">Back to sign in</Button>
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Registered email" error={error}>
        <Input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
        />
      </Field>
      <Button type="submit" size="lg" full loading={loading}>
        Send reset link
      </Button>
      <Link
        href="/login"
        className="flex items-center justify-center gap-1.5 text-[12.5px] font-medium text-[var(--muted)] hover:text-[var(--ink)]"
      >
        <ArrowLeft className="size-3.5" /> Back to sign in
      </Link>
    </form>
  );
}

export default function ForgotPasswordPage() {
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-[var(--bg)] px-4 py-10">
      <div className="pointer-events-none absolute -left-32 -top-32 size-[420px] rounded-full bg-[var(--gold)] opacity-[0.12] blur-3xl" />
      <div className="w-full max-w-[420px]">
        <ReceiptPaper>
          <div className="px-6 pb-7 pt-7">
            <div className="text-center">
              <Logo className="mx-auto h-[48px] w-[140px]" priority />
              <p className="mx-auto mt-2 max-w-[34ch] font-mono text-[9px] uppercase leading-relaxed tracking-[0.14em] text-[var(--muted)]">{SOCIETY.legalName}</p>
              <h1 className="mt-1.5 text-[21px] font-bold tracking-tight text-[var(--ink)]">Reset your password</h1>
              <p className="mx-auto mt-1.5 max-w-[32ch] text-[12.5px] leading-relaxed text-[var(--muted)]">
                Enter the email linked to your villa. We send a secure link — no OTP charges.
              </p>
            </div>
            <div className="my-5 border-t border-dashed border-[var(--border-strong)]" />
            <Suspense fallback={<div className="h-40" />}>
              <ForgotForm />
            </Suspense>
          </div>
        </ReceiptPaper>
      </div>
    </div>
  );
}
