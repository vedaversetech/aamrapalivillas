import { NextResponse } from "next/server";
import { adminAuth, adminConfigured, adminDb, verifyPassword } from "@/lib/firebase-admin";

export const runtime = "nodejs";

/** Sign in with a saved mobile number: resolve → verify password → custom token. */
export async function POST(request: Request) {
  if (!adminConfigured()) {
    return NextResponse.json(
      { error: "Mobile sign-in is not configured on this deployment." },
      { status: 501 },
    );
  }
  const body = (await request.json().catch(() => null)) as { identifier?: string; password?: string } | null;
  const digits = (body?.identifier ?? "").replace(/\D/g, "").slice(-10);
  const password = body?.password ?? "";
  if (digits.length !== 10 || !password) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }

  const snapshot = await adminDb()
    .collection("users")
    .where("mobiles", "array-contains", digits)
    .limit(1)
    .get();

  if (snapshot.empty) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }

  const userDoc = snapshot.docs[0];
  const email = String(userDoc.data().email ?? "");
  if (!email || !(await verifyPassword(email, password))) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }

  if (userDoc.data().active === false) {
    return NextResponse.json({ error: "Account is deactivated" }, { status: 403 });
  }

  const token = await adminAuth().createCustomToken(userDoc.id);
  return NextResponse.json({ token });
}
