"use client";

import { AuthProvider } from "./auth-provider";
import { DataProvider } from "./data-provider";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <DataProvider>{children}</DataProvider>
    </AuthProvider>
  );
}
