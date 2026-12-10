"use client";

import { AppProviders } from "@/components/providers/app-providers";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppProviders>
      <div className="fixed right-4 top-4 z-20">
        <ThemeToggle />
      </div>
      {children}
    </AppProviders>
  );
}
