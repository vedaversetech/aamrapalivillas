"use client";

import { Badge } from "@/components/ui/primitives";
import { formatDate, inr, periodsLabel } from "@/lib/format";
import type { Payment } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FileImage, Repeat } from "lucide-react";

const statusTone = {
  verified: "success",
  pending: "warn",
  rejected: "danger",
} as const;

const statusLabel = {
  verified: "Verified",
  pending: "In review",
  rejected: "Rejected",
} as const;

export function PaymentRow({
  payment,
  onClick,
  showVilla = false,
}: {
  payment: Payment;
  onClick?: () => void;
  showVilla?: boolean;
}) {
  const Wrapper = onClick ? "button" : "div";
  return (
    <Wrapper
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition",
        onClick && "hover:bg-[var(--surface-2)]",
      )}
    >
      <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--surface-3)] text-[var(--muted)]">
        {payment.kind === "drive" ? <Repeat className="size-4" /> : <FileImage className="size-4" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-[var(--ink)]">
          {showVilla && <span className="mr-1.5 font-mono text-[12px] text-[var(--muted)]">#{payment.villa}</span>}
          {payment.kind === "drive" ? "Drive contribution" : periodsLabel(payment.periods)}
        </p>
        <p className="truncate text-[11.5px] text-[var(--muted)]">
          {formatDate(payment.paidOn)} · {payment.mode} · <span className="font-mono">{payment.tid.slice(-8)}</span>
        </p>
      </div>
      <div className="text-right">
        <p className="font-mono text-[13px] font-semibold text-[var(--ink)]">{inr(payment.amount)}</p>
        <Badge tone={statusTone[payment.status]} className="mt-0.5 px-1.5 py-0 text-[10px]">
          {statusLabel[payment.status]}
        </Badge>
      </div>
    </Wrapper>
  );
}
