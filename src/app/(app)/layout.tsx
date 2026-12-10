"use client";

import { AppProviders } from "@/components/providers/app-providers";
import { AppShell } from "@/components/app/app-shell";
import { AuthGate } from "@/components/app/auth-gate";
import { ShakeReporter } from "@/components/app/shake-reporter";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppProviders>
      <AuthGate>
        <AppShell>{children}</AppShell>
        <ShakeReporter />
      </AuthGate>
    </AppProviders>
  );
}
