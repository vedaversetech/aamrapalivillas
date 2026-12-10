"use client";

import Link from "next/link";
import { Check, Clock3, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { monthKey } from "@/lib/format";
import type { PeriodState } from "@/lib/domain";

export interface GridCell {
  period: { year: number; month: number };
  short: string;
  state: PeriodState;
}

const stateStyles: Record<PeriodState, string> = {
  paid: "bg-[var(--brand)] text-white border-transparent",
  review: "bg-[var(--warn-soft)] text-[var(--warn)] border-[var(--warn)]/40",
  due: "bg-[var(--surface)] text-[var(--danger)] border-[var(--danger)]/35 hover:border-[var(--danger)]",
  upcoming: "bg-[var(--surface-2)] text-[var(--muted)] border-[var(--border)]",
};

export function PeriodGrid({
  cells,
  interactive = true,
  selected = [],
  onToggle,
  compact = false,
}: {
  cells: GridCell[];
  interactive?: boolean;
  selected?: string[];
  onToggle?: (key: string) => void;
  compact?: boolean;
}) {
  return (
    <div className={cn("grid gap-1.5", compact ? "grid-cols-6" : "grid-cols-3 sm:grid-cols-4 md:grid-cols-6")}>
      {cells.map((cell) => {
        const key = monthKey(cell.period);
        const isSelected = selected.includes(key);
        const selectable = cell.state === "due" || isSelected;
        const content = (
          <>
            <span className="text-[11.5px] font-semibold">{cell.short}</span>
            <span className="mt-0.5">
              {cell.state === "paid" ? (
                <Check className="size-3.5" />
              ) : cell.state === "review" ? (
                <Clock3 className="size-3.5" />
              ) : (
                <Minus className="size-3 opacity-50" />
              )}
            </span>
          </>
        );

        const classes = cn(
          "flex flex-col items-center justify-center rounded-xl border py-2 transition-all",
          stateStyles[cell.state],
          isSelected && "ring-2 ring-[var(--brand)] ring-offset-1 ring-offset-[var(--surface)]",
          interactive && selectable && "cursor-pointer hover:-translate-y-0.5",
          !selectable && "cursor-default opacity-90",
        );

        if (interactive && selectable && onToggle) {
          return (
            <button key={key} type="button" onClick={() => onToggle(key)} className={classes} aria-pressed={isSelected}>
              {content}
            </button>
          );
        }
        if (!interactive && cell.state === "due") {
          return (
            <Link key={key} href={`/pay?periods=${key}`} className={classes}>
              {content}
            </Link>
          );
        }
        return (
          <div key={key} className={classes}>
            {content}
          </div>
        );
      })}
    </div>
  );
}
