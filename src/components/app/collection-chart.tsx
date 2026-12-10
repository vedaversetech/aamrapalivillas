"use client";

import { inr } from "@/lib/format";
import { cn } from "@/lib/utils";

export function CollectionChart({
  points,
}: {
  points: { label: string; total: number; year: number; month: number }[];
}) {
  const max = Math.max(1, ...points.map((p) => p.total));
  return (
    <div className="flex h-40 items-end gap-1.5">
      {points.map((point, index) => {
        const height = Math.max(3, (point.total / max) * 100);
        const isCurrent = index === points.length - 1;
        return (
          <div key={`${point.year}-${point.month}`} className="group relative flex flex-1 flex-col items-center gap-1.5">
            <div className="pointer-events-none absolute -top-8 z-10 hidden whitespace-nowrap rounded-lg bg-[var(--ink)] px-2 py-1 font-mono text-[10px] text-[var(--surface)] group-hover:block">
              {inr(point.total, { compact: true })}
            </div>
            <div className="flex h-32 w-full items-end">
              <div
                className={cn(
                  "w-full rounded-t-md transition-all duration-500",
                  isCurrent ? "bg-[var(--brand)]" : "bg-[var(--brand)]/30 group-hover:bg-[var(--brand)]/60",
                )}
                style={{ height: `${height}%` }}
              />
            </div>
            <span className={cn("text-[9.5px]", isCurrent ? "font-semibold text-[var(--ink)]" : "text-[var(--muted)]")}>
              {point.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
