import { NextResponse } from "next/server";
import { bumpRevision, currentRevision, mysqlConfigured, one, run } from "@/lib/server/db";
import {
  activeSession,
  atLeast,
  createSession,
  destroySession,
  hashPassword,
  newToken,
  publicIdForToken,
  sessionToken,
  setPassword,
  touchSession,
  updateLastLogin,
  verifyPassword,
} from "@/lib/server/auth";
import {
  allActiveSessions,
  blockSession,
  isDeviceBlocked,
  loginContext,
  recordLoginEvent,
  revokeOtherSessions,
  revokeSession,
  sessionOverview,
  unblockDevice,
} from "@/lib/server/sessions";
import {
  checkPaymentPeriods,
  createUserRecord,
  deleteDriveRecord,
  deletePaymentRecord,
  emailTaken,
  findUserByIdentifier,
  getPayment,
  getSettings,
  getUserById,
  getUserWithHash,
  insertPayment,
  insertReport,
  listAudit,
  listDrives,
  listPayments,
  listReports,
  listUsers,
  listVillas,
  logAuditRecord,
  periodClash,
  saveDriveRecord,
  saveSettingsRecord,
  saveUser,
  tidExists,
  updatePaymentRecord,
  updateProfileRecord,
  updateReportRecord,
  updateVillaRecord,
  yearsWithPayments,
} from "@/lib/server/store";
import { checkRazorpayCredentials } from "@/lib/server/razorpay";
import {
  clearGatewayConfig,
  gatewayCredentials,
  gatewayStatus,
  markGatewayVerified,
  saveGatewayConfig,
} from "@/lib/server/gateway";
import { contactChangedEmail, passwordResetEmail, sendMail } from "@/lib/email";
import { SOCIETY } from "@/lib/config";
import type { Drive, Payment, Role, SocietySettings, User } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Payload = Record<string, any>;

class RpcError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = "error") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function requireUser(): Promise<User> {
  const token = await sessionToken();
  if (!token) throw new RpcError(401, "Please sign in to continue.", "unauthenticated");
  const session = await activeSession(token);
  if (!session) throw new RpcError(401, "Your session has expired. Please sign in again.", "unauthenticated");
  const user = await getUserById(session.user_id);
  if (!user || !user.active) throw new RpcError(403, "This account is not active.", "inactive");
  await touchSession(token);
  return user;
}

function requireRole(user: User, minimum: Role) {
  if (!atLeast(user.role, minimum)) {
    throw new RpcError(403, "You do not have permission for this action.", "forbidden");
  }
}

/** Owners may only touch their own villa's records. */
function ownVillaOnly(user: User, villa: string) {
  if (user.role === "owner" && villa !== user.villa) {
    throw new RpcError(403, "You can only manage your own villa's records.", "forbidden");
  }
}

/** Never leak the password hash to the browser. */
function stripHash(found: User & { passwordHash?: string }): User {
  const copy: User & { passwordHash?: string } = { ...found };
  delete copy.passwordHash;
  return copy;
}

async function audit(actor: User, action: string, target: string, meta?: string) {
  await logAuditRecord({ actorId: actor.id, actorName: actor.ownerName, action, target, meta });
}

interface RpcContext {
  request: Request;
}

const ACTIONS: Record<string, (payload: Payload, ctx: RpcContext) => Promise<unknown>> = {
  // ------------------------------------------------------------------ auth
  "auth.signIn": async ({ identifier, password }, { request }) => {
    const found = await findUserByIdentifier(String(identifier ?? ""));
    if (!found) throw new RpcError(401, "Email/mobile or password is incorrect.", "invalid");
    if (!found.active) throw new RpcError(403, "This account has been deactivated. Please contact the office.", "inactive");
    const ok = await verifyPassword(String(password ?? ""), found.passwordHash);
    if (!ok) throw new RpcError(401, "Email/mobile or password is incorrect.", "invalid");

    const meta = await loginContext(request);
    if (await isDeviceBlocked(found.id, meta.userAgent)) {
      await recordLoginEvent(found.id, "blocked", meta);
      await bumpRevision();
      throw new RpcError(
        403,
        "This device has been blocked for your account. Sign in from another device or contact the society office.",
        "device_blocked",
      );
    }

    await createSession(found.id, meta);
    await updateLastLogin(found.id);
    await recordLoginEvent(found.id, "success", meta);
    await bumpRevision();
    return stripHash(found);
  },

  "auth.signOut": async () => {
    await destroySession();
    await bumpRevision();
    return true;
  },

  "auth.restore": async () => {
    const token = await sessionToken();
    if (!token) return null;
    const session = await activeSession(token);
    if (!session) return null;
    const user = await getUserById(session.user_id);
    if (!user || !user.active) return null;
    await touchSession(token);
    return user;
  },

  "auth.emailAvailable": async ({ email }) => !(await emailTaken(String(email ?? ""))),

  "auth.requestPasswordReset": async ({ email }) => {
    const found = await findUserByIdentifier(String(email ?? ""));
    if (!found) return true; // never reveal whether an account exists
    const token = newToken();
    const expires = new Date(Date.now() + 60 * 60 * 1000);
    await run("INSERT INTO password_resets (token, user_id, expires_at) VALUES (?, ?, ?)", [
      token,
      found.id,
      expires.toISOString().slice(0, 19).replace("T", " "),
    ]);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const mail = passwordResetEmail({
      ownerName: found.ownerName,
      resetUrl: `${appUrl}/reset-password?token=${token}`,
    });
    await sendMail({ to: found.email, ...mail });
    return true;
  },

  "auth.resetPassword": async ({ token, password }) => {
    const row = await one<{ user_id: string; expires_at: string; used: number }>(
      "SELECT user_id, expires_at, used FROM password_resets WHERE token = ?",
      [String(token ?? "")],
    );
    if (!row || row.used || new Date(row.expires_at.replace(" ", "T")).getTime() < Date.now()) {
      throw new RpcError(400, "This reset link has expired. Please request a new one.", "expired");
    }
    await setPassword(row.user_id, await hashPassword(String(password ?? "")));
    await run("UPDATE password_resets SET used = 1 WHERE token = ?", [String(token)]);
    return true;
  },

  "auth.changePassword": async ({ current, next }) => {
    const user = await requireUser();
    const withHash = await getUserWithHash(user.id);
    if (!withHash) throw new RpcError(404, "Account not found.", "not_found");
    if (!(await verifyPassword(String(current ?? ""), withHash.passwordHash))) {
      throw new RpcError(400, "Current password is incorrect.", "invalid");
    }
    await setPassword(user.id, await hashPassword(String(next ?? "")));
    await audit(user, "password.changed", user.villa);
    await bumpRevision();
    return true;
  },

  // ----------------------------------------------------------------- users
  "users.list": async () => {
    const user = await requireUser();
    requireRole(user, "coordinator");
    return listUsers();
  },

  "users.get": async ({ id }) => {
    const user = await requireUser();
    if (user.role === "owner" && user.id !== id) throw new RpcError(403, "Not allowed.", "forbidden");
    return getUserById(String(id));
  },

  "users.find": async ({ identifier }) => {
    await requireUser();
    const found = await findUserByIdentifier(String(identifier ?? ""));
    if (!found) return null;
    return stripHash(found);
  },

  "users.save": async ({ user: record }) => {
    const actor = await requireUser();
    requireRole(actor, "admin");
    const next = record as User;
    if (await emailTaken(next.email, next.id)) {
      throw new RpcError(400, "This email is already linked to another villa account.", "email_taken");
    }
    const saved = await saveUser(next);
    await audit(actor, "user.saved", saved.villa, saved.role);
    await bumpRevision();
    return saved;
  },

  "users.create": async ({ villa, ownerName, email, password, role, extraVehicles, billingFrom }) => {
    const actor = await requireUser();
    requireRole(actor, "admin");
    const villaNo = String(villa ?? "").trim();
    if (!villaNo) throw new RpcError(400, "Enter a villa number.", "invalid_villa");
    if (await emailTaken(String(email))) {
      throw new RpcError(400, "This email is already linked to another villa account.", "email_taken");
    }
    const start = billingFrom === undefined || billingFrom === null || billingFrom === "" ? undefined : String(billingFrom);
    if (start && !/^\d{4}-(0[1-9]|1[0-2])$/.test(start)) {
      throw new RpcError(400, "Billing start must look like 2026-12.", "invalid_billing_from");
    }
    const created = await createUserRecord({
      villa: villaNo,
      ownerName: String(ownerName),
      email: String(email),
      passwordHash: await hashPassword(String(password)),
      role: (role as Role) ?? "owner",
      extraVehicles: Number(extraVehicles ?? 0),
      billingFrom: start,
    });
    await audit(actor, "user.created", created.villa, created.role);
    await bumpRevision();
    return created;
  },

  "users.updateProfile": async ({ id, patch }) => {
    const actor = await requireUser();
    if (actor.role === "owner" && actor.id !== id) throw new RpcError(403, "Not allowed.", "forbidden");
    if (actor.id !== id) requireRole(actor, "coordinator");

    const target = await getUserById(String(id));
    if (!target) throw new RpcError(404, "Account not found.", "not_found");

    const email = String(patch?.email ?? "").toLowerCase().trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      throw new RpcError(400, "Enter a valid email address.", "invalid_email");
    }
    if (await emailTaken(email, String(id))) {
      throw new RpcError(400, "This email is already linked to another villa account.", "email_taken");
    }
    const mobiles = Array.isArray(patch?.mobiles) ? (patch.mobiles as string[]).slice(0, 5) : target.mobiles;

    const updated = await updateProfileRecord(String(id), { email, mobiles });
    const emailChanged = email !== target.email.toLowerCase();
    const mobilesChanged = JSON.stringify(mobiles) !== JSON.stringify(target.mobiles);

    if (emailChanged || mobilesChanged) {
      await audit(
        actor,
        emailChanged ? "profile.email_changed" : "profile.updated",
        `Villa ${target.villa}`,
        emailChanged ? `${target.email} → ${email}` : `${mobiles.length} mobile number(s)`,
      );

      // The office always hears about a new sign-in address — that is the only
      // way back into the account, so a typo or a takeover is caught at once.
      if (emailChanged) {
        const settings = await getSettings();
        const mail = contactChangedEmail({
          ownerName: target.ownerName,
          villa: target.villa,
          actor: actor.id === target.id ? `${target.ownerName} (self)` : actor.ownerName,
          emailChanged,
          before: { email: target.email, mobiles: target.mobiles },
          after: { email, mobiles },
        });
        await sendMail({ to: settings.supportEmail || SOCIETY.supportEmail, ...mail });
      }
    }

    await bumpRevision();
    return updated;
  },

  "users.setPassword": async ({ id, password }) => {
    const actor = await requireUser();
    requireRole(actor, "admin");
    const target = await getUserById(String(id));
    if (!target) throw new RpcError(404, "Account not found.", "not_found");
    const value = String(password ?? "");
    if (value.length < 8 || !/[a-zA-Z]/.test(value) || !/\d/.test(value)) {
      throw new RpcError(400, "Use at least 8 characters with a letter and a number.", "weak_password");
    }
    await setPassword(target.id, await hashPassword(value));
    await audit(actor, "user.password_set", `Villa ${target.villa}`);
    await run("DELETE FROM sessions WHERE user_id = ?", [target.id]);
    await bumpRevision();
    return true;
  },

  // ---------------------------------------------------------------- villas
  "villas.list": async () => {
    await requireUser();
    return listVillas();
  },

  "villas.update": async ({ villa, patch }) => {
    const actor = await requireUser();
    requireRole(actor, "manager");
    if (patch?.ownerName !== undefined) requireRole(actor, "admin");
    const updated = await updateVillaRecord(String(villa), patch ?? {});
    await audit(
      actor,
      "villa.updated",
      String(villa),
      patch?.extraVehicles !== undefined ? `extra four-wheelers: ${patch.extraVehicles}` : undefined,
    );
    await bumpRevision();
    return updated;
  },

  // -------------------------------------------------------------- payments
  "payments.list": async () => {
    const user = await requireUser();
    const all = await listPayments();
    return user.role === "owner" ? all.filter((p) => p.villa === user.villa) : all;
  },

  "payments.create": async ({ input }) => {
    const actor = await requireUser();
    const record = input as Payment;
    ownVillaOnly(actor, record.villa);
    if (actor.role === "owner" && record.status && record.status !== "pending") {
      throw new RpcError(403, "Only the office can verify payments.", "forbidden");
    }
    if (record.tid && (await tidExists(record.tid))) {
      throw new RpcError(409, "This transaction ID has already been recorded.", "duplicate_tid");
    }
    const settings = await getSettings();
    const periodProblem = checkPaymentPeriods(record.periods ?? [], settings.paymentYears ?? []);
    if (periodProblem) throw new RpcError(400, periodProblem, "invalid_periods");
    const clash = await periodClash(record.villa, record.periods ?? []);
    if (clash) {
      throw new RpcError(
        409,
        `A payment for ${String(clash.month).padStart(2, "0")}/${clash.year} is already on record.`,
        "duplicate_period",
      );
    }
    const created = await insertPayment({
      villa: record.villa,
      ownerName: record.ownerName,
      email: record.email,
      kind: record.kind,
      driveId: record.driveId,
      periods: record.periods ?? [],
      amount: record.amount,
      paidOn: record.paidOn,
      mode: record.mode,
      tid: record.tid,
      proofUrl: record.proofUrl,
      proofPath: record.proofPath,
      status: record.status,
      note: record.note,
      source: record.source,
    });
    await audit(actor, "payment.created", `${created.villa} · ${created.tid}`);
    await bumpRevision();
    return created;
  },

  "payments.bulkCreate": async ({ inputs }) => {
    const actor = await requireUser();
    requireRole(actor, "manager");
    let count = 0;
    for (const record of (inputs ?? []) as Payment[]) {
      if (record.tid && (await tidExists(record.tid))) continue;
      if (await periodClash(record.villa, record.periods ?? [])) continue;
      await insertPayment({ ...record, status: record.status ?? "verified", source: "migration" });
      count += 1;
    }
    await audit(actor, "payments.imported", `${count} rows`);
    await bumpRevision();
    return count;
  },

  "payments.update": async ({ id, patch }) => {
    const actor = await requireUser();
    requireRole(actor, "coordinator");
    const patchData = patch as Partial<Payment>;
    if (patchData.tid && (await tidExists(patchData.tid, String(id)))) {
      throw new RpcError(409, "This transaction ID belongs to another record.", "duplicate_tid");
    }
    const updated = await updatePaymentRecord(String(id), patchData);
    if (!updated) throw new RpcError(404, "Payment not found.", "not_found");
    await audit(actor, `payment.${updated.status === "verified" ? "verified" : "updated"}`, updated.villa);
    await bumpRevision();
    return updated;
  },

  "payments.delete": async ({ id }) => {
    const actor = await requireUser();
    requireRole(actor, "manager");
    const record = await getPayment(String(id));
    if (!record) throw new RpcError(404, "Payment not found.", "not_found");
    await deletePaymentRecord(String(id));
    await audit(actor, "payment.deleted", record.villa, record.tid);
    await bumpRevision();
    return true;
  },

  // ---------------------------------------------------------------- drives
  "drives.list": async () => {
    await requireUser();
    return listDrives();
  },

  "drives.save": async ({ drive }) => {
    const actor = await requireUser();
    requireRole(actor, "manager");
    const saved = await saveDriveRecord({ ...(drive as Drive), createdBy: actor.ownerName });
    await audit(actor, "drive.saved", saved.title);
    await bumpRevision();
    return saved;
  },

  "drives.delete": async ({ id }) => {
    const actor = await requireUser();
    requireRole(actor, "manager");
    await deleteDriveRecord(String(id));
    await audit(actor, "drive.deleted", String(id));
    await bumpRevision();
    return true;
  },

  // --------------------------------------------------------------- reports
  "reports.list": async () => {
    const user = await requireUser();
    const all = await listReports();
    return atLeast(user.role, "coordinator") ? all : all.filter((r) => r.userId === user.id);
  },

  "reports.create": async ({ input }) => {
    const user = await requireUser();
    const created = await insertReport({
      villa: user.villa,
      userId: user.id,
      userName: user.ownerName,
      category: input.category,
      message: input.message,
      page: input.page,
      status: "open",
      snapshotUrl: input.snapshot ?? undefined,
      context: input.context,
    });
    await bumpRevision();
    return created;
  },

  "reports.reply": async ({ id, reply, status }) => {
    const user = await requireUser();
    requireRole(user, "coordinator");
    const current = (await listReports()).find((r) => r.id === String(id));
    if (!current) throw new RpcError(404, "Report not found.", "not_found");
    const replies = [
      ...current.replies,
      {
        id: newToken().slice(0, 8),
        authorId: user.id,
        authorName: user.ownerName,
        authorRole: user.role,
        message: String((reply as { message?: string })?.message ?? ""),
        at: new Date().toISOString(),
      },
    ];
    const updated = await updateReportRecord(String(id), { replies, status });
    await audit(user, "report.replied", current.code);
    await bumpRevision();
    return updated;
  },

  // -------------------------------------------------------------- settings
  "settings.get": async () => {
    await requireUser();
    return getSettings();
  },

  "settings.save": async ({ patch }) => {
    const actor = await requireUser();
    requireRole(actor, "admin");
    const nextYears = (patch as Partial<SocietySettings>)?.paymentYears;
    if (nextYears) {
      const current = await getSettings();
      const locked = await yearsWithPayments();
      const removed = (current.paymentYears ?? []).filter((year) => !nextYears.includes(year) && locked.has(year));
      if (removed.length) {
        throw new RpcError(
          400,
          `${removed.join(", ")} cannot be closed — payments are already recorded for that year.`,
          "year_locked",
        );
      }
    }
    const saved = await saveSettingsRecord(patch as Partial<SocietySettings>);
    await audit(actor, "settings.updated", "society");
    await bumpRevision();
    return saved;
  },

  // ----------------------------------------------------------------- audit
  "audit.list": async () => {
    const user = await requireUser();
    requireRole(user, "coordinator");
    return listAudit();
  },

  "audit.log": async ({ entry }) => {
    const user = await requireUser();
    await logAuditRecord({
      actorId: user.id,
      actorName: user.ownerName,
      action: String(entry?.action ?? "action"),
      target: String(entry?.target ?? ""),
      meta: entry?.meta,
    });
    return true;
  },

  "live.revision": async () => {
    await requireUser();
    return currentRevision();
  },

  // --------------------------------------------------------------- gateway
  "gateway.get": async () => {
    const user = await requireUser();
    requireRole(user, "admin");
    return gatewayStatus();
  },

  "gateway.save": async ({ keyId, keySecret, webhookSecret, enabled }) => {
    const actor = await requireUser();
    requireRole(actor, "admin");

    const id = String(keyId ?? "").trim();
    const secret = String(keySecret ?? "").trim();
    const hook = String(webhookSecret ?? "").trim();

    if (id && !/^rzp_(test|live)_[A-Za-z0-9]{6,}$/.test(id)) {
      throw new RpcError(400, "That Key ID does not look right — it starts with rzp_test_ or rzp_live_.", "invalid_key");
    }
    if (secret && secret.length < 10) {
      throw new RpcError(400, "The Key Secret looks too short. Copy the whole value from Razorpay.", "invalid_secret");
    }
    if (hook && hook.length < 6) {
      throw new RpcError(400, "The webhook secret looks too short. Copy the secret you set in Razorpay.", "invalid_webhook");
    }
    // Blank inputs keep whatever is already stored, so flipping the switch does
    // not require typing the secret again.
    const stored = await gatewayCredentials();
    const nextKeyId = id || stored.keyId;
    const nextSecret = secret || stored.keySecret;
    if (!nextKeyId || !nextSecret) {
      throw new RpcError(400, "Enter the Key ID and Key Secret to switch payments on.", "missing_keys");
    }

    // Keys must work before the switch is allowed on — Razorpay decides, not us.
    if (enabled) {
      const probe = await checkRazorpayCredentials({ keyId: nextKeyId, keySecret: nextSecret });
      if (!probe.ok) throw new RpcError(400, probe.error, "keys_rejected");
    }

    const saved = await saveGatewayConfig(
      { keyId: id || undefined, keySecret: secret || undefined, webhookSecret: hook || undefined, enabled: Boolean(enabled) },
      actor.ownerName,
    );
    await audit(actor, "gateway.updated", "razorpay", saved.enabled ? (saved.testMode ? "test mode" : "live mode") : "disabled");
    await bumpRevision();
    return saved;
  },

  "gateway.test": async () => {
    const actor = await requireUser();
    requireRole(actor, "admin");
    const credentials = await gatewayCredentials();
    if (!credentials.keyId || !credentials.keySecret) {
      throw new RpcError(400, "Add the Razorpay keys first.", "not_configured");
    }
    const probe = await checkRazorpayCredentials(credentials);
    if (!probe.ok) throw new RpcError(400, probe.error, "keys_rejected");
    await markGatewayVerified(actor.ownerName);
    await audit(actor, "gateway.verified", "razorpay", credentials.testMode ? "test mode" : "live mode");
    await bumpRevision();
    return gatewayStatus();
  },

  "gateway.clear": async () => {
    const actor = await requireUser();
    requireRole(actor, "admin");
    const status = await clearGatewayConfig(actor.ownerName);
    await audit(actor, "gateway.removed", "razorpay");
    await bumpRevision();
    return status;
  },

  // -------------------------------------------------------------- sessions
  "sessions.list": async () => {
    const user = await requireUser();
    const token = await sessionToken();
    const currentId = token ? await publicIdForToken(token) : null;
    return sessionOverview(user.id, currentId);
  },

  "sessions.revoke": async ({ id, userId }) => {
    const actor = await requireUser();
    const targetId = userId && userId !== actor.id ? String(userId) : actor.id;
    if (targetId !== actor.id) {
      requireRole(actor, "coordinator");
      const target = await getUserById(targetId);
      if (!target) throw new RpcError(404, "Account not found.", "not_found");
      await audit(actor, "session.revoked", target.villa, "by staff");
    } else {
      await audit(actor, "session.revoked", actor.villa);
    }
    const removed = await revokeSession(targetId, String(id));
    if (!removed) throw new RpcError(404, "That session has already ended.", "not_found");
    const token = await sessionToken();
    const currentId = token ? await publicIdForToken(token) : null;
    await bumpRevision();
    return { current: String(id) === currentId };
  },

  "sessions.revokeOthers": async () => {
    const user = await requireUser();
    const token = await sessionToken();
    const currentId = token ? await publicIdForToken(token) : null;
    const count = await revokeOtherSessions(user.id, currentId);
    await audit(user, "session.revoked_others", user.villa, `${count} device(s)`);
    await bumpRevision();
    return count;
  },

  "sessions.block": async ({ id, userId }) => {
    const actor = await requireUser();
    const targetId = userId && userId !== actor.id ? String(userId) : actor.id;
    if (targetId !== actor.id) {
      requireRole(actor, "coordinator");
      const target = await getUserById(targetId);
      if (!target) throw new RpcError(404, "Account not found.", "not_found");
      await audit(actor, "session.blocked", target.villa, "by staff");
    } else {
      await audit(actor, "session.blocked", actor.villa);
    }
    const blocked = await blockSession(targetId, String(id), actor.ownerName);
    if (!blocked) throw new RpcError(404, "That session has already ended.", "not_found");
    await bumpRevision();
    return true;
  },

  "sessions.unblock": async ({ id, userId }) => {
    const actor = await requireUser();
    const targetId = userId && userId !== actor.id ? String(userId) : actor.id;
    if (targetId !== actor.id) requireRole(actor, "coordinator");
    const removed = await unblockDevice(targetId, String(id));
    if (!removed) throw new RpcError(404, "That device is not blocked.", "not_found");
    await audit(actor, "session.unblocked", actor.villa);
    await bumpRevision();
    return true;
  },

  "sessions.all": async () => {
    const actor = await requireUser();
    requireRole(actor, "coordinator");
    const token = await sessionToken();
    const currentId = token ? await publicIdForToken(token) : null;
    return allActiveSessions(currentId);
  },
};

export async function POST(request: Request) {
  if (!mysqlConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        code: "not_configured",
        error: "The database is not configured yet. Set MYSQL_HOST, MYSQL_DATABASE, MYSQL_USER and MYSQL_PASSWORD.",
      },
      { status: 503 },
    );
  }
  let body: { action?: string; payload?: Payload };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Malformed request." }, { status: 400 });
  }
  const action = String(body.action ?? "");
  const handler = ACTIONS[action];
  if (!handler) {
    return NextResponse.json({ ok: false, error: `Unknown action: ${action}` }, { status: 404 });
  }
  try {
    const data = await handler(body.payload ?? {}, { request });
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    if (error instanceof RpcError) {
      return NextResponse.json({ ok: false, error: error.message, code: error.code }, { status: error.status });
    }
    console.error(`[rpc:${action}]`, error);
    const message = error instanceof Error ? error.message : "Unexpected error.";
    return NextResponse.json({ ok: false, error: message, code: "server_error" }, { status: 500 });
  }
}
