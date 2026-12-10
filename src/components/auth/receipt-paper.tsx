import { cn } from "@/lib/utils";

export function ReceiptPaper({
  children,
  className,
  notches = true,
}: {
  children: React.ReactNode;
  className?: string;
  notches?: boolean;
}) {
  return (
    <div className={cn("relative", className)}>
      <div className="relative overflow-hidden rounded-t-[22px] bg-[var(--receipt)] shadow-[var(--shadow-lg)] ring-1 ring-black/5">
        {notches && (
          <>
            <span className="absolute -left-2.5 top-[132px] size-5 rounded-full bg-[var(--bg)]" />
            <span className="absolute -right-2.5 top-[132px] size-5 rounded-full bg-[var(--bg)]" />
          </>
        )}
        <div className="grain absolute inset-0 opacity-60" aria-hidden />
        <div className="relative">{children}</div>
      </div>
      <div className="receipt-bottom h-4 rounded-none bg-[var(--receipt)]" />
    </div>
  );
}

export function Barcode({ className }: { className?: string }) {
  const widths = [2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 1, 2, 3, 1, 2, 4, 1, 3, 1, 2, 2, 1, 4, 1, 2, 3, 1];
  return (
    <div className={cn("flex h-10 items-end gap-[2px]", className)} aria-hidden>
      {widths.map((w, i) => (
        <span
          key={i}
          className="h-full bg-[var(--ink)] opacity-80"
          style={{ width: `${w}px`, opacity: i % 3 === 0 ? 0.9 : 0.65 }}
        />
      ))}
    </div>
  );
}
