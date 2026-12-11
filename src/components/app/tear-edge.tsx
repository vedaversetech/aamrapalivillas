import { cn } from "@/lib/utils";

/**
 * Torn edge of a thermal printer receipt. The band is painted in the page
 * colour and notched with paper-coloured teeth, so it sits *inside* the
 * receipt over its own edge. Inline SVG keeps it sharp when printed.
 */
export function TearEdge({
  side,
  className,
  teeth = 46,
}: {
  side: "top" | "bottom";
  className?: string;
  teeth?: number;
}) {
  const width = 100;
  const step = width / teeth;
  const start = side === "top" ? 1 : 0;
  const peak = side === "top" ? 0 : 1;
  const corner = side === "top" ? 0 : 1;

  const zigzag: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const x = i * step;
    zigzag.push(`${(x + step / 2).toFixed(3)},${peak}`, `${(x + step).toFixed(3)},${start}`);
  }
  const path = `M0,${corner} L0,${start} L${zigzag.join(" L")} L${width},${corner} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} 1`}
      preserveAspectRatio="none"
      aria-hidden
      className={cn("pointer-events-none absolute inset-x-0 z-10 block h-2 w-full text-[var(--bg)]", className)}
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}
