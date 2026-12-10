import { NextResponse } from "next/server";
import { adminConfigured, adminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { email?: string } | null;
  const email = (body?.email ?? "").trim().toLowerCase();
  if (!email) return NextResponse.json({ available: false }, { status: 400 });
  if (!adminConfigured()) return NextResponse.json({ available: true });

  const snapshot = await adminDb().collection("users").where("email", "==", email).limit(1).get();
  return NextResponse.json({ available: snapshot.empty });
}
