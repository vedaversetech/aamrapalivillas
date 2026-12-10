import { NextResponse } from "next/server";
import { currentRevision, mysqlConfigured } from "@/lib/server/db";
import { gatewayStatus } from "@/lib/server/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Simple probe used after deploying: DB reachable? payments configured? */
export async function GET() {
  const mode = process.env.NEXT_PUBLIC_DATA_MODE ?? "demo";
  const database =
    mode === "mysql"
      ? await currentRevision()
          .then((revision) => ({ connected: true, revision }))
          .catch((error: unknown) => ({
            connected: false,
            error: error instanceof Error ? error.message : "unknown error",
          }))
      : undefined;

  const healthy = mode !== "mysql" || Boolean(database?.connected);

  return NextResponse.json(
    {
      ok: healthy,
      mode,
      mysqlConfigured: mysqlConfigured(),
      razorpay: (await gatewayStatus().catch(() => ({ enabled: false }))).enabled,
      database,
      time: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 },
  );
}
