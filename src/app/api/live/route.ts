import { NextResponse } from "next/server";
import { activeSession, sessionToken } from "@/lib/server/auth";
import { currentRevision, mysqlConfigured } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Tiny long-poll endpoint that powers instant cross-device updates.
 *
 * The client keeps a socket-ish loop: it asks "has anything changed since
 * revision N?" and the server answers as soon as the counter moves (or after
 * ~20s, so proxies don't time out). Every write in /api/rpc bumps that counter,
 * so an admin verifying a payment reaches every open tab in well under a second.
 */
export async function GET(request: Request) {
  if (!mysqlConfigured()) {
    return NextResponse.json({ ok: false, error: "Database not configured." }, { status: 503 });
  }
  const token = await sessionToken();
  const session = token ? await activeSession(token) : null;
  if (!session) return NextResponse.json({ ok: false, error: "Please sign in." }, { status: 401 });

  const url = new URL(request.url);
  const since = Number(url.searchParams.get("since") ?? 0) || 0;
  const started = Date.now();
  // Vercel's Hobby plan kills a request after 10s, so the window is tunable:
  // set LIVE_WAIT_MS=8000 there, leave it at 20s on a normal server.
  const wait = Number(process.env.LIVE_WAIT_MS ?? 20_000);
  const deadline = started + Math.min(25_000, Math.max(1_000, Number.isFinite(wait) ? wait : 20_000));

  let revision = await currentRevision();
  while (revision <= since && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    revision = await currentRevision();
  }

  return NextResponse.json(
    { ok: true, revision },
    { headers: { "cache-control": "no-store, max-age=0" } },
  );
}
