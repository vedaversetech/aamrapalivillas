"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Button, Field, Input } from "@/components/ui/primitives";
import { ReceiptPaper } from "@/components/auth/receipt-paper";
import { passwordSchema, zodErrors } from "@/lib/validation";
import { SOCIETY } from "@/lib/config";
import { Logo } from "@/components/brand/logo";

function ResetForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { backend } = useAuth();
  const code = params.get("oobCode") ?? params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = passwordSchema.safeParse(password);
    const next: Record<string, string> = parsed.success ? {} : zodErrors(parsed.error);
    if (password !== confirm) next.confirm = "Passwords do not match";
    if (!code) next.form = "This reset link is invalid or has expired. Request a new one.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setLoading(true);
    try {
      await backend?.resetPassword(code, parsed.success ? parsed.data : password);
      toast.success("Password updated. Please sign in.");
      router.replace("/login");
    } catch {
      toast.error("Could not reset the password. The link may have expired.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {errors.form && (
        <p className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-[12.5px] text-[var(--danger)]">{errors.form}</p>
      )}
      <Field label="New password" error={errors.form === undefined ? errors.password : undefined} hint="8+ characters with a letter and a number">
        <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
      </Field>
      <Field label="Confirm password" error={errors.confirm}>
        <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
      </Field>
      <Button type="submit" size="lg" full loading={loading}>
        Update password
      </Button>
      <Link href="/login" className="block text-center text-[12.5px] font-medium text-[var(--muted)] hover:text-[var(--ink)]">
        Back to sign in
      </Link>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="grid min-h-dvh place-items-center bg-[var(--bg)] px-4 py-10">
      <div className="w-full max-w-[420px]">
        <ReceiptPaper>
          <div className="px-6 pb-7 pt-7">
            <div className="text-center">
              <Logo className="mx-auto h-[48px] w-[140px]" priority />
              <p className="mx-auto mt-2 max-w-[34ch] font-mono text-[9px] uppercase leading-relaxed tracking-[0.14em] text-[var(--muted)]">{SOCIETY.legalName}</p>
              <h1 className="mt-1.5 text-[21px] font-bold tracking-tight text-[var(--ink)]">Choose a new password</h1>
            </div>
            <div className="my-5 border-t border-dashed border-[var(--border-strong)]" />
            <Suspense fallback={<div className="h-52" />}>
              <ResetForm />
            </Suspense>
          </div>
        </ReceiptPaper>
      </div>
    </div>
  );
}
