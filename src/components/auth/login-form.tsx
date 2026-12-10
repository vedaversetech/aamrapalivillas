"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AtSign, Eye, EyeOff, KeyRound, LogIn } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Button, Field, Input } from "@/components/ui/primitives";
import { AppError } from "@/lib/backend";
import { DEMO_LOGIN, DEMO_MODE } from "@/lib/config";
import { loginSchema, zodErrors, type FieldErrors } from "@/lib/validation";

export function LoginForm() {
  const { signIn } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  const next = params.get("next") || "/dashboard";

  const submit = async (event: React.FormEvent, override?: { identifier: string; password: string }) => {
    event.preventDefault();
    const values = override ?? { identifier, password };
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const user = await signIn(values.identifier, values.password);
      toast.success(`Welcome back, ${user.ownerName.replace(/^(Mr|Mrs|Ms|Dr)\.?\s+/i, "")}`);
      router.replace(next);
    } catch (error) {
      const message = error instanceof AppError ? error.message : "Could not sign in. Please try again.";
      toast.error(message);
      setErrors({ password: message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Email or mobile number" error={errors.identifier}>
        <div className="relative">
          <AtSign className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
          <Input
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="you@example.com"
            autoComplete="username"
            inputMode="email"
            className="pl-10"
            aria-invalid={!!errors.identifier}
          />
        </div>
      </Field>

      <Field label="Password" error={errors.password}>
        <div className="relative">
          <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
          <Input
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="current-password"
            className="pl-10 pr-11"
            aria-invalid={!!errors.password}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-3)]"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Field>

      <div className="flex items-center justify-between text-[12.5px]">
        <label className="flex items-center gap-2 text-[var(--muted)]">
          <input type="checkbox" defaultChecked className="size-3.5 accent-[var(--brand)]" />
          Keep me signed in
        </label>
        <Link href="/forgot-password" className="font-medium text-[var(--brand)] hover:underline">
          Forgot password?
        </Link>
      </div>

      <Button type="submit" size="lg" full loading={loading}>
        {!loading && <LogIn className="size-4" />} Sign in to portal
      </Button>

      {DEMO_MODE && (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-2)] p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
            Preview accounts
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              full
              onClick={(e) => {
                setIdentifier(DEMO_LOGIN.admin.email);
                setPassword(DEMO_LOGIN.admin.password);
                void submit(e, { identifier: DEMO_LOGIN.admin.email, password: DEMO_LOGIN.admin.password });
              }}
            >
              Admin (Villa 25)
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              full
              onClick={(e) => {
                setIdentifier(DEMO_LOGIN.owner.email);
                setPassword(DEMO_LOGIN.owner.password);
                void submit(e, { identifier: DEMO_LOGIN.owner.email, password: DEMO_LOGIN.owner.password });
              }}
            >
              Owner (Villa 17)
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
