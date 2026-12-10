"use client";

import { Badge } from "@/components/ui/primitives";
import type { Payment } from "@/lib/types";

export function StatusBadge({ status }: { status: Payment["status"] }) {
  const map = {
    verified: { tone: "success" as const, label: "Verified" },
    pending: { tone: "warn" as const, label: "In review" },
    rejected: { tone: "danger" as const, label: "Rejected" },
  };
  const meta = map[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}
