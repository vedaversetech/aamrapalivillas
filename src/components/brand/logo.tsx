import { cn } from "@/lib/utils";
import { SOCIETY } from "@/lib/config";

/**
 * The society's real logo, in both published versions. The dark-mode artwork is
 * light-on-transparent, so globals.css swaps the <img> based on the
 * `data-theme` attribute set by the theme provider — no JS involved.
 */
export function Logo({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <span className={cn("relative inline-block shrink-0", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo-light.png"
        alt={SOCIETY.name}
        className="logo-on-light h-full w-full object-contain"
        width={300}
        height={103}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo-dark.png"
        alt=""
        aria-hidden
        className="logo-on-dark h-full w-full object-contain"
        width={300}
        height={103}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
      />
    </span>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Logo className="h-9 w-[104px]" priority />
      <div className="leading-tight">
        <div className="text-[12px] font-bold tracking-tight text-[var(--ink)]">{SOCIETY.name}</div>
        <div className="mt-0.5 text-[8.5px] font-medium uppercase leading-[1.5] tracking-[0.09em] text-[var(--muted)]">
          Villa Owners Co Op Housing Services Society Ltd.
        </div>
      </div>
    </div>
  );
}
