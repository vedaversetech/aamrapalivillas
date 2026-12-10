"use client";

import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Tiny OpenStreetMap embed — no API key, no SDK. It is only mounted when the
 * sign-in actually has coordinates, and it loads lazily so it never slows the
 * page down. `referrerPolicy="no-referrer"` keeps the portal URL private.
 */
export function LocationMap({
  lat,
  lon,
  label,
  className,
}: {
  lat: number;
  lon: number;
  label?: string;
  className?: string;
}) {
  const pad = 0.02;
  const bbox = [lon - pad, lat - pad / 1.6, lon + pad, lat + pad / 1.6].join("%2C");
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lon}`;

  return (
    <div className={cn("overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)]", className)}>
      <iframe
        src={src}
        title={label ? `Approximate sign-in location — ${label}` : "Approximate sign-in location"}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="h-full min-h-32 w-full"
      />
      <a
        href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=12/${lat}/${lon}`}
        target="_blank"
        rel="noreferrer noopener"
        className="flex items-center gap-1.5 border-t border-[var(--border)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--muted)] transition hover:text-[var(--ink)]"
      >
        <MapPin className="size-3" />
        {label || "Approximate area"} · open map
      </a>
    </div>
  );
}
