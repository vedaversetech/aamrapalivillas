"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";

const TILE = 256;

/** Web-Mercator pixel position of a coordinate at a given zoom. */
function worldPixels(lat: number, lon: number, zoom: number) {
  const scale = TILE * 2 ** zoom;
  const clamped = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const sin = Math.sin((clamped * Math.PI) / 180);
  return {
    x: ((lon + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

/**
 * Small map of an approximate sign-in location drawn from OpenStreetMap tiles.
 *
 * It replaces the openstreetmap.org embed, whose built-in footer ("Report a
 * problem | Make a Donation | API terms") cannot be styled away because it is a
 * cross-origin iframe. This keeps only the attribution the ODbL licence
 * requires, as one discreet line. No API key, no SDK, no code until rendered.
 */
export function LocationMap({
  lat,
  lon,
  label,
  className,
  zoom = 12,
}: {
  lat: number;
  lon: number;
  label?: string;
  className?: string;
  zoom?: number;
}) {
  const { list, offsetX, offsetY } = useMemo(() => {
    const { x, y } = worldPixels(lat, lon, zoom);
    const centerX = Math.floor(x / TILE);
    const centerY = Math.floor(y / TILE);
    const count = 2 ** zoom;
    const tiles: { key: string; url: string; left: number; top: number }[] = [];
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const ty = centerY + dy;
        if (ty < 0 || ty >= count) continue;
        const tx = (((centerX + dx) % count) + count) % count;
        tiles.push({
          key: `${dx}:${dy}`,
          url: `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`,
          left: (dx + 1) * TILE,
          top: (dy + 1) * TILE,
        });
      }
    }
    return { list: tiles, offsetX: x - centerX * TILE + TILE, offsetY: y - centerY * TILE + TILE };
  }, [lat, lon, zoom]);

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)]",
        className,
      )}
    >
      <div className="absolute inset-0">
        <div
          className="absolute left-1/2 top-1/2"
          style={{ transform: `translate(${-offsetX}px, ${-offsetY}px)`, width: TILE * 3, height: TILE * 3 }}
        >
          {list.map((tile) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={tile.key}
              src={tile.url}
              alt=""
              loading="lazy"
              width={TILE}
              height={TILE}
              draggable={false}
              // `max-w-none` matters: the wrapper is a zero-origin point and the
              // global img reset (max-width:100%) would collapse the tiles to 0px.
              className="absolute max-w-none select-none"
              style={{ left: tile.left, top: tile.top }}
            />
          ))}
        </div>

        <span className="absolute left-1/2 top-1/2 block size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[var(--brand)] shadow-md" />

        <a
          href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=${zoom}/${lat}/${lon}`}
          target="_blank"
          rel="noreferrer noopener"
          title={label ? `${label} — open in OpenStreetMap` : "Open in OpenStreetMap"}
          className="absolute bottom-0 right-0 rounded-tl bg-black/45 px-1.5 py-0.5 text-[9px] leading-tight text-white/85 transition hover:bg-black/60"
        >
          © OpenStreetMap
        </a>
      </div>
    </div>
  );
}
