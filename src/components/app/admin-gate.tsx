"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { Button, Card } from "@/components/ui/primitives";
import { STAFF_ROLES } from "@/lib/config";

export function AdminGate({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user || !STAFF_ROLES.includes(user.role)) {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[var(--warn-soft)] text-[var(--warn)]">
          <ShieldAlert className="size-5" />
        </span>
        <h2 className="mt-3 text-[16px] font-semibold text-[var(--ink)]">Society office access only</h2>
        <p className="mx-auto mt-1 max-w-sm text-[13px] text-[var(--muted)]">
          Your account does not have manager rights. Ask an admin to grant access from Team &amp; access.
        </p>
        <Link href="/dashboard" className="mt-4 inline-block">
          <Button variant="secondary">Back to my home</Button>
        </Link>
      </Card>
    );
  }
  return <>{children}</>;
}
