"use client";

import { forwardRef } from "react";
import { cn, initials } from "@/lib/utils";
import { Loader2 } from "lucide-react";

/* ------------------------------- Button ------------------------------- */
type Variant = "primary" | "secondary" | "ghost" | "danger" | "gold" | "soft";
type Size = "sm" | "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary:
    "bg-[var(--brand)] text-white shadow-[0_10px_24px_-12px_var(--brand)] hover:bg-[var(--brand-strong)] active:translate-y-px",
  secondary:
    "bg-[var(--surface)] text-[var(--ink)] border border-[var(--border-strong)] hover:bg-[var(--surface-2)]",
  ghost: "text-[var(--ink-soft)] hover:bg-[var(--surface-3)]",
  danger: "bg-[var(--danger)] text-white hover:opacity-90",
  gold: "bg-[var(--gold)] text-[#241a05] hover:bg-[var(--gold-strong)] font-semibold",
  soft: "bg-[var(--brand-soft)] text-[var(--brand-strong)] hover:brightness-[0.97]",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-[13px] gap-1.5 rounded-lg",
  md: "h-11 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-6 text-[15px] gap-2 rounded-xl",
  icon: "h-10 w-10 rounded-xl justify-center",
};

export const Button = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: Variant;
    size?: Size;
    loading?: boolean;
    full?: boolean;
  }
>(function Button(
  { className, variant = "primary", size = "md", loading, full, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center font-medium transition-all duration-150 select-none",
        "disabled:opacity-55 disabled:pointer-events-none outline-none",
        variants[variant],
        sizes[size],
        full && "w-full",
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

/* ------------------------------- Inputs ------------------------------- */
export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn(
          "h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-sm text-[var(--ink)]",
          "placeholder:text-[var(--muted)] transition-colors",
          "focus:border-[var(--brand)] focus:ring-4 focus:ring-[var(--brand-ring)] focus:outline-none",
          "disabled:bg-[var(--surface-3)] disabled:text-[var(--muted)]",
          className,
        )}
        {...props}
      />
    );
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={cn(
          "w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)]",
          "placeholder:text-[var(--muted)] transition-colors resize-y min-h-24",
          "focus:border-[var(--brand)] focus:ring-4 focus:ring-[var(--brand-ring)] focus:outline-none",
          className,
        )}
        {...props}
      />
    );
  },
);

export function Label({ className, children, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label className={cn("mb-1.5 block text-[13px] font-medium text-[var(--ink-soft)]", className)} {...props}>
      {children}
    </label>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      {label && <Label>{label}</Label>}
      {children}
      {error ? (
        <p className="mt-1.5 text-[12.5px] font-medium text-[var(--danger)]">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-[12.5px] text-[var(--muted)]">{hint}</p>
      ) : null}
    </div>
  );
}

/* ------------------------------- Surfaces ------------------------------- */
export function Card({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-3 px-5 pt-5", className)}>
      <div>
        <h3 className="text-[15px] font-semibold tracking-tight text-[var(--ink)]">{title}</h3>
        {subtitle && <p className="mt-0.5 text-[13px] text-[var(--muted)]">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------- Badge ------------------------------- */
const badgeTones = {
  success: "bg-[var(--success-soft)] text-[var(--success)]",
  warn: "bg-[var(--warn-soft)] text-[var(--warn)]",
  danger: "bg-[var(--danger-soft)] text-[var(--danger)]",
  muted: "bg-[var(--surface-3)] text-[var(--muted)]",
  brand: "bg-[var(--brand-soft)] text-[var(--brand-strong)]",
  gold: "bg-[var(--gold-soft)] text-[var(--gold-strong)]",
} as const;

export function Badge({
  tone = "muted",
  className,
  children,
}: {
  tone?: keyof typeof badgeTones;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold tracking-wide",
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ------------------------------- Skeleton ------------------------------- */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4 w-full", className)} />;
}

export function SkeletonCard() {
  return (
    <Card className="p-5">
      <Skeleton className="mb-3 h-3 w-24" />
      <Skeleton className="mb-2 h-7 w-40" />
      <Skeleton className="h-3 w-32" />
    </Card>
  );
}

/* ------------------------------- Misc ------------------------------- */
export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-[var(--surface-3)]", className)}>
      <div
        className="h-full rounded-full bg-[var(--brand)] transition-[width] duration-500"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <div
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full bg-[var(--brand-soft)] text-[12px] font-bold text-[var(--brand-strong)]",
        className,
      )}
    >
      {initials(name)}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-strong)] px-6 py-12 text-center">
      {icon && <div className="mb-1 text-[var(--muted)]">{icon}</div>}
      <p className="text-sm font-semibold text-[var(--ink)]">{title}</p>
      {description && <p className="max-w-sm text-[13px] text-[var(--muted)]">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-[var(--border)]", className)} />;
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-[var(--border-strong)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--muted)]">
      {children}
    </kbd>
  );
}
