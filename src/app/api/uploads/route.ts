import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { activeSession, sessionToken } from "@/lib/server/auth";
import { getUserById } from "@/lib/server/store";
import { mysqlConfigured } from "@/lib/server/db";

export const runtime = "nodejs";

const MAX_BYTES = 4 * 1024 * 1024;

/** Stores payment proofs on disk next to the app (Hostinger/VPS friendly). */
export async function POST(request: Request) {
  // Serverless hosts (Vercel) give the app a read-only filesystem. Say so
  // plainly instead of failing with a filesystem error mid-upload.
  if (process.env.VERCEL || process.env.UPLOADS_DISABLED === "true") {
    return NextResponse.json(
      {
        ok: false,
        code: "upload_unavailable",
        error:
          "This deployment cannot store images. Record the entry without a screenshot, or host the app where the disk is writable.",
      },
      { status: 501 },
    );
  }

  const token = await sessionToken();
  const session = token ? await activeSession(token) : null;
  if (!session) return NextResponse.json({ ok: false, error: "Please sign in." }, { status: 401 });
  const user = await getUserById(session.user_id);
  if (!user) return NextResponse.json({ ok: false, error: "Account not found." }, { status: 403 });

  const form = await request.formData();
  const file = form.get("file");
  const rawPath = String(form.get("path") ?? "proofs/unknown.jpg");

  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "No file received." }, { status: 400 });
  }
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    return NextResponse.json({ ok: false, error: "Only JPG, PNG or WebP images are accepted." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ ok: false, error: "Image is larger than 4 MB." }, { status: 413 });
  }

  // Never trust the caller's path: rebuild it from the villa + a safe file name.
  const safeName = path.basename(rawPath).replace(/[^a-zA-Z0-9._-]/g, "_");
  const relative = path.join("proofs", user.villa.replace(/[^a-zA-Z0-9]+/g, "-"), safeName);
  const target = path.join(process.cwd(), "public", "uploads", relative);

  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, Buffer.from(await file.arrayBuffer()));

  const url = `/uploads/${relative.split(path.sep).join("/")}`;
  return NextResponse.json({ ok: true, data: { url, path: relative, storage: mysqlConfigured() ? "disk" : "disk" } });
}
