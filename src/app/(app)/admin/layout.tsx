"use client";

import { AdminGate } from "@/components/app/admin-gate";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminGate>{children}</AdminGate>;
}
