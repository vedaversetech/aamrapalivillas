"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="grid min-h-dvh place-items-center bg-[var(--bg)]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="size-6 animate-spin text-[var(--brand)]" />
          <p className="text-[13px] text-[var(--muted)]">Opening your portal…</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
