import { cn } from "@/lib/utils";
import { SOCIETY } from "@/lib/config";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("size-9", className)} aria-hidden>
      <circle cx="29" cy="17" r="12" fill="var(--gold)" opacity="0.92" />
      <circle cx="29" cy="17" r="12" fill="none" stroke="var(--brand)" strokeWidth="1.6" />
      <circle cx="14.5" cy="23" r="8" fill="var(--gold-soft)" opacity="0.85" />
      <circle cx="14.5" cy="23" r="8" fill="none" stroke="var(--brand)" strokeWidth="1.6" />
      <path d="M4 35c10-3.2 30-3.2 40 0" stroke="var(--gold)" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M6 41.5c9-2.4 27-2.4 36 0" stroke="var(--brand)" strokeWidth="2.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      <div className="min-w-0 leading-none">
        <div className="text-[15px] font-bold tracking-tight text-[var(--ink)]">{SOCIETY.name}</div>
        <div className="mt-1 text-[9px] font-medium uppercase leading-[1.45] tracking-[0.1em] text-[var(--muted)]">
          Villa Owners Co Op
          <br />
          Housing Services Society Ltd.
        </div>
      </div>
    </div>
  );
}
