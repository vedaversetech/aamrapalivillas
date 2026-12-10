"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemeMode } from "@/components/providers/theme-provider";
import { cn } from "@/lib/utils";

const options: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: "light", label: "Light", icon: Sun },
  { mode: "system", label: "System", icon: Monitor },
  { mode: "dark", label: "Dark", icon: Moon },
];

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { mode, setMode } = useTheme();
  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1",
      )}
    >
      {options.map(({ mode: value, label, icon: Icon }) => {
        const active = mode === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            title={label}
            onClick={() => setMode(value)}
            className={cn(
              "grid place-items-center rounded-lg transition-all",
              compact ? "size-7" : "size-8",
              active
                ? "bg-[var(--surface)] text-[var(--brand)] shadow-sm"
                : "text-[var(--muted)] hover:text-[var(--ink)]",
            )}
          >
            <Icon className={compact ? "size-3.5" : "size-4"} />
            <span className="sr-only">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
