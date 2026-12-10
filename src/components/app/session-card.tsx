"use client";

import { Ban, Globe, Laptop, Monitor, ShieldOff, Smartphone, Tablet, Undo2 } from "lucide-react";
import { Badge, Button } from "@/components/ui/primitives";
import { futureTime, relativeTime } from "@/lib/format";
import { agentLabel, ipLabel, placeLabel } from "@/lib/session-info";
import type { ActiveSession } from "@/lib/types";
import { cn } from "@/lib/utils";

export function DeviceIcon({ device, className }: { device: string; className?: string }) {
  const Icon =
    device === "Mobile" ? Smartphone : device === "Tablet" ? Tablet : device === "Desktop" ? Monitor : Laptop;
  return <Icon className={className} />;
}

/** Pulsing green dot — the session making this request. */
export function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex size-2 shrink-0 rounded-full bg-[var(--success)] live-beacon", className)}>
      <span className="sr-only">Currently signed in here</span>
    </span>
  );
}

export function SessionCard({
  session,
  onRevoke,
  onBlock,
  busy,
  compact,
}: {
  session: ActiveSession;
  onRevoke?: () => void;
  onBlock?: () => void;
  busy?: boolean;
  compact?: boolean;
}) {
  const place = placeLabel(session);
  const known = Boolean(session.city || session.country);

  return (
    <div
      className={cn(
        "flex flex-wrap items-start gap-3 rounded-2xl border p-3.5 transition",
        session.current
          ? "border-[var(--success)]/40 bg-[var(--success-soft)]/40"
          : "border-[var(--border)] bg-[var(--surface)]",
      )}
    >
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-xl",
          session.current ? "bg-[var(--success-soft)] text-[var(--success)]" : "bg-[var(--surface-2)] text-[var(--muted)]",
        )}
      >
        <DeviceIcon device={session.device} className="size-4.5" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[13.5px] font-semibold text-[var(--ink)]">{agentLabel(session)}</p>
          {session.current ? (
            <Badge tone="success">
              <LiveDot /> This device
            </Badge>
          ) : (
            <Badge tone="muted">{session.device}</Badge>
          )}
        </div>

        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[var(--muted)]">
          <Globe className="size-3" />
          <span className="font-mono text-[11px] text-[var(--ink-soft)]">{ipLabel(session.ip)}</span>
          <span aria-hidden>·</span>
          <span className={known ? undefined : "italic"}>{place}</span>
        </p>

        <p className="mt-1 text-[11.5px] text-[var(--muted)]">
          Signed in {relativeTime(session.createdAt)}
          {session.lastSeenAt && ` · last active ${relativeTime(session.lastSeenAt)}`}
          {!compact && ` · expires ${futureTime(session.expiresAt)}`}
        </p>
      </div>

      {(onRevoke || onBlock) && (
        <div className="flex shrink-0 items-center gap-1.5">
          {onRevoke && (
            <Button variant="secondary" size="sm" onClick={onRevoke} disabled={busy}>
              <ShieldOff className="size-3.5" />
              {session.current ? "Sign out" : "Revoke"}
            </Button>
          )}
          {onBlock && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onBlock}
              disabled={busy}
              className="text-[var(--danger)] hover:bg-[var(--danger-soft)]"
            >
              <Ban className="size-3.5" /> Block
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function BlockedDeviceRow({
  label,
  meta,
  blockedBy,
  createdAt,
  onUnblock,
  busy,
}: {
  label: string;
  meta: string;
  blockedBy?: string;
  createdAt: string;
  onUnblock: () => void;
  busy?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 px-3 py-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--danger-soft)] text-[var(--danger)]">
        <Ban className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">{label}</p>
        <p className="text-[11px] text-[var(--muted)]">
          {meta}
          {blockedBy ? ` · blocked by ${blockedBy}` : ""} · {relativeTime(createdAt)}
        </p>
      </div>
      <Button variant="ghost" size="sm" onClick={onUnblock} disabled={busy} className="text-[var(--brand-strong)]">
        <Undo2 className="size-3.5" /> Unblock
      </Button>
    </div>
  );
}
