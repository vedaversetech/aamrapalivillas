"use client";

import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: React.ReactNode;
  tone?: "default" | "brand" | "gold" | "warn" | "danger";
}) {
  const tones = {
    default: "bg-[var(--surface-3)] text-[var(--muted)]",
    brand: "bg-[var(--brand-soft)] text-[var(--brand)]",
    gold: "bg-[var(--gold-soft)] text-[var(--gold-strong)]",
    warn: "bg-[var(--warn-soft)] text-[var(--warn)]",
    danger: "bg-[var(--danger-soft)] text-[var(--danger)]",
  };
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11.5px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">{label}</p>
        {icon && <span className={cn("grid size-8 place-items-center rounded-lg", tones[tone])}>{icon}</span>}
      </div>
      <p className="mt-2 font-mono text-[22px] font-bold leading-none tracking-tight text-[var(--ink)]">{value}</p>
      {hint && <p className="mt-1.5 text-[11.5px] text-[var(--muted)]">{hint}</p>}
    </div>
  );
}
