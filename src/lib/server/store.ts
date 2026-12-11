import "server-only";
import { dateOnly, iso, one, parseJson, rows, run } from "./db";
import type {
  AuditEntry,
  Drive,
  IssueReport,
  Payment,
  PaymentMode,
  PaymentSource,
  PaymentStatus,
  Period,
  SocietySettings,
  User,
} from "../types";
import { DEFAULT_SETTINGS } from "../config";
import { newId } from "./auth";
import { receiptSignature } from "./receipt-code";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export function mapUser(row: Row): User {
  return {
    id: String(row.id),
    villa: String(row.villa),
    ownerName: String(row.owner_name ?? ""),
    email: String(row.email ?? ""),
    mobiles: parseJson<string[]>(row.mobiles, []),
    role: (row.role ?? "owner") as User["role"],
    active: Boolean(row.active),
    extraVehicles: Number(row.extra_vehicles ?? 0),
    vehicles: parseJson<string[]>(row.vehicles, []),
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
    lastLoginAt: iso(row.last_login_at),
  };
}

const USER_SELECT = `SELECT u.*, COALESCE(v.extra_vehicles, 0) AS extra_vehicles, v.vehicles AS vehicles
  FROM users u LEFT JOIN villas v ON v.villa = u.villa`;

export async function findUserByIdentifier(identifier: string) {
  const needle = identifier.trim().toLowerCase();
  const digits = needle.replace(/\D/g, "").slice(-10);
  const byEmail = await one<Row>(`${USER_SELECT} WHERE LOWER(u.email) = ?`, [needle]);
  if (byEmail) return { ...mapUser(byEmail), passwordHash: String(byEmail.password_hash) };
  if (digits.length === 10) {
    const byMobile = await one<Row>(
      `${USER_SELECT} WHERE JSON_SEARCH(u.mobiles, 'one', ?) IS NOT NULL
         OR JSON_SEARCH(u.mobiles, 'one', ?) IS NOT NULL`,
      [`%${digits}%`, `%${digits}`],
    );
    if (byMobile) return { ...mapUser(byMobile), passwordHash: String(byMobile.password_hash) };
  }
  return null;
}

export async function getUserById(id: string) {
  const row = await one<Row>(`${USER_SELECT} WHERE u.id = ?`, [id]);
  return row ? mapUser(row) : null;
}

export async function getUserWithHash(id: string) {
  const row = await one<Row>(`${USER_SELECT} WHERE u.id = ?`, [id]);
  return row ? { ...mapUser(row), passwordHash: String(row.password_hash) } : null;
}

export async function listUsers() {
  const result = await rows<Row>(`${USER_SELECT} ORDER BY u.role DESC, u.villa + 0, u.villa`);
  return result.map(mapUser);
}

export async function emailTaken(email: string, exceptUserId?: string) {
  const row = await one<Row>("SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1", [email.trim().toLowerCase()]);
  if (!row) return false;
  return String(row.id) !== exceptUserId;
}

export async function saveUser(user: User) {
  await run(
    `INSERT INTO users (id, villa, owner_name, email, mobiles, role, active, password_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE villa = VALUES(villa), owner_name = VALUES(owner_name),
       email = VALUES(email), mobiles = VALUES(mobiles), role = VALUES(role), active = VALUES(active)`,
    [
      user.id || newId(),
      user.villa,
      user.ownerName,
      user.email.toLowerCase(),
      JSON.stringify(user.mobiles ?? []),
      user.role,
      user.active ? 1 : 0,
      "",
    ],
  );
  await run(
    `INSERT INTO villas (villa, owner_name, extra_vehicles, vehicles)
     VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE owner_name = VALUES(owner_name),
       extra_vehicles = VALUES(extra_vehicles), vehicles = VALUES(vehicles), updated_at = NOW()`,
    [user.villa, user.ownerName, user.extraVehicles ?? 0, JSON.stringify(user.vehicles ?? [])],
  );
  return (await getUserById(user.id)) ?? user;
}

export async function createUserRecord(input: {
  villa: string;
  ownerName: string;
  email: string;
  mobiles?: string[];
  role?: User["role"];
  passwordHash: string;
  extraVehicles?: number;
  /** YYYY-MM the villa starts being billed; empty = the society ledger start. */
  billingFrom?: string;
}) {
  const id = newId();
  await run(
    `INSERT INTO users (id, villa, owner_name, email, mobiles, role, active, password_hash)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    [
      id,
      input.villa,
      input.ownerName,
      input.email.toLowerCase(),
      JSON.stringify(input.mobiles ?? []),
      input.role ?? "owner",
      input.passwordHash,
    ],
  );
  await run(
    `INSERT INTO villas (villa, owner_name, extra_vehicles, vehicles, billing_from)
     VALUES (?, ?, ?, JSON_ARRAY(), ?)
     ON DUPLICATE KEY UPDATE owner_name = VALUES(owner_name), billing_from = VALUES(billing_from), updated_at = NOW()`,
    [input.villa, input.ownerName, input.extraVehicles ?? 0, input.billingFrom || null],
  );
  return (await getUserById(id))!;
}

export async function updateProfileRecord(id: string, patch: { email: string; mobiles: string[] }) {
  await run("UPDATE users SET email = ?, mobiles = ? WHERE id = ?", [
    patch.email.toLowerCase(),
    JSON.stringify(patch.mobiles),
    id,
  ]);
  return getUserById(id);
}

export async function listVillas() {
  const result = await rows<Row>("SELECT * FROM villas");
  return result.map((row) => ({
    villa: String(row.villa),
    ownerName: String(row.owner_name ?? ""),
    extraVehicles: Number(row.extra_vehicles ?? 0),
    vehicles: parseJson<string[]>(row.vehicles, []),
    billingFrom: row.billing_from ? String(row.billing_from) : null,
  }));
}

export async function updateVillaRecord(
  villa: string,
  patch: { ownerName?: string; extraVehicles?: number; vehicles?: string[] },
) {
  const current = await one<Row>("SELECT * FROM villas WHERE villa = ?", [villa]);
  const ownerName = patch.ownerName ?? current?.owner_name ?? "";
  const extraVehicles = patch.extraVehicles ?? Number(current?.extra_vehicles ?? 0);
  const vehicles = patch.vehicles ?? parseJson<string[]>(current?.vehicles, []);
  await run(
    `INSERT INTO villas (villa, owner_name, extra_vehicles, vehicles) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE owner_name = VALUES(owner_name), extra_vehicles = VALUES(extra_vehicles),
       vehicles = VALUES(vehicles), updated_at = NOW()`,
    [villa, ownerName, Math.max(0, Math.min(9, extraVehicles)), JSON.stringify(vehicles)],
  );
  // Keep the login record's display name in sync with the villa master.
  if (patch.ownerName !== undefined) {
    await run("UPDATE users SET owner_name = ? WHERE villa = ?", [ownerName, villa]);
  }
  return one<Row>("SELECT * FROM villas WHERE villa = ?", [villa]).then((row) => ({
    villa: String(row!.villa),
    ownerName: String(row!.owner_name ?? ""),
    extraVehicles: Number(row!.extra_vehicles ?? 0),
    vehicles: parseJson<string[]>(row!.vehicles, []),
  }));
}

export function mapPayment(row: Row): Payment {
  return {
    id: String(row.id),
    villa: String(row.villa),
    ownerName: String(row.owner_name ?? ""),
    email: String(row.email ?? ""),
    kind: (row.kind ?? "maintenance") as Payment["kind"],
    driveId: row.drive_id ? String(row.drive_id) : undefined,
    periods: parseJson<Period[]>(row.periods, []),
    amount: Number(row.amount ?? 0),
    paidOn: dateOnly(row.paid_on),
    mode: (row.mode ?? "UPI") as PaymentMode,
    tid: String(row.tid ?? ""),
    proofUrl: row.proof_url ? String(row.proof_url) : undefined,
    proofPath: row.proof_path ? String(row.proof_path) : undefined,
    status: (row.status ?? "pending") as PaymentStatus,
    note: row.note ? String(row.note) : undefined,
    rejectReason: row.reject_reason ? String(row.reject_reason) : undefined,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : undefined,
    reviewedAt: iso(row.reviewed_at),
    source: (row.source ?? "portal") as PaymentSource,
    verifyCode: receiptSignature(String(row.id)),
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
  };
}

export interface PaymentRecordInput {
  id?: string;
  villa: string;
  ownerName: string;
  email: string;
  kind: Payment["kind"];
  driveId?: string;
  periods: Period[];
  amount: number;
  paidOn: string;
  mode: PaymentMode;
  tid: string;
  proofUrl?: string;
  proofPath?: string;
  status?: PaymentStatus;
  note?: string;
  source?: PaymentSource;
  reviewedBy?: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  createdAt?: string;
}

export async function listPayments() {
  const result = await rows<Row>("SELECT * FROM payments ORDER BY paid_on DESC, created_at DESC");
  return result.map(mapPayment);
}

export async function getPayment(id: string) {
  const row = await one<Row>("SELECT * FROM payments WHERE id = ?", [id]);
  return row ? mapPayment(row) : null;
}

/** Receipts print a 10-character number; accept it in place of the full UUID. */
export async function getPaymentByCode(code: string) {
  if (!/^[A-Za-z0-9]{6,12}$/.test(code)) return null;
  const row = await one<Row>(
    "SELECT * FROM payments WHERE RIGHT(REPLACE(id, '-', ''), ?) = ? LIMIT 1",
    [code.length, code],
  );
  return row ? mapPayment(row) : null;
}

export async function insertPayment(input: PaymentRecordInput) {
  const id = input.id ?? newId();
  const reviewedAt = input.status === "verified" ? new Date() : null;
  await run(
    `INSERT INTO payments (id, villa, owner_name, email, kind, drive_id, periods, amount, paid_on, mode, tid,
       proof_url, proof_path, status, note, reviewed_by, reviewed_at, source, gateway_order_id, gateway_payment_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.villa,
      input.ownerName,
      input.email,
      input.kind,
      input.driveId ?? null,
      JSON.stringify(input.periods ?? []),
      input.amount,
      input.paidOn,
      input.mode,
      input.tid,
      input.proofUrl ?? null,
      input.proofPath ?? null,
      input.status ?? "pending",
      input.note ?? null,
      input.reviewedBy ?? null,
      reviewedAt ? reviewedAt.toISOString().slice(0, 19).replace("T", " ") : null,
      input.source ?? "portal",
      input.gatewayOrderId ?? null,
      input.gatewayPaymentId ?? null,
      (input.createdAt ?? new Date().toISOString()).slice(0, 19).replace("T", " "),
    ],
  );
  return (await getPayment(id))!;
}

export async function findPaymentByGatewayId(paymentId: string) {
  const row = await one<Row>("SELECT * FROM payments WHERE gateway_payment_id = ? OR tid = ? LIMIT 1", [
    paymentId,
    paymentId,
  ]);
  return row ? mapPayment(row) : null;
}

export async function updatePaymentRecord(id: string, patch: Partial<Payment>) {
  const current = await getPayment(id);
  if (!current) return null;
  const next = { ...current, ...patch };
  await run(
    `UPDATE payments SET amount = ?, paid_on = ?, mode = ?, tid = ?, status = ?, note = ?, reject_reason = ?,
       reviewed_by = ?, reviewed_at = ?, periods = ?, kind = ?, drive_id = ?, proof_url = ?, proof_path = ?
     WHERE id = ?`,
    [
      next.amount,
      next.paidOn,
      next.mode,
      next.tid,
      next.status,
      next.note ?? null,
      next.rejectReason ?? null,
      next.reviewedBy ?? null,
      next.reviewedAt ? next.reviewedAt.slice(0, 19).replace("T", " ") : null,
      JSON.stringify(next.periods ?? []),
      next.kind,
      next.driveId ?? null,
      next.proofUrl ?? null,
      next.proofPath ?? null,
      id,
    ],
  );
  return getPayment(id);
}

export async function deletePaymentRecord(id: string) {
  await run("DELETE FROM payments WHERE id = ?", [id]);
}

export function mapDrive(row: Row): Drive {
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description ?? ""),
    kind: (row.kind ?? "festival") as Drive["kind"],
    amount: Number(row.amount ?? 0),
    flexibleAmount: Boolean(row.flexible_amount),
    dueDate: dateOnly(row.due_date),
    emoji: String(row.emoji ?? "🎉"),
    active: Boolean(row.active),
    createdBy: String(row.created_by ?? ""),
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
  };
}

export async function listDrives() {
  const result = await rows<Row>("SELECT * FROM drives ORDER BY created_at DESC");
  return result.map(mapDrive);
}

export async function saveDriveRecord(drive: Drive) {
  const id = drive.id || newId();
  await run(
    `INSERT INTO drives (id, title, description, kind, amount, flexible_amount, due_date, emoji, active, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description), kind = VALUES(kind),
       amount = VALUES(amount), flexible_amount = VALUES(flexible_amount), due_date = VALUES(due_date),
       emoji = VALUES(emoji), active = VALUES(active)`,
    [
      id,
      drive.title,
      drive.description,
      drive.kind,
      drive.amount,
      drive.flexibleAmount ? 1 : 0,
      drive.dueDate,
      drive.emoji,
      drive.active ? 1 : 0,
      drive.createdBy ?? "",
    ],
  );
  const row = await one<Row>("SELECT * FROM drives WHERE id = ?", [id]);
  return mapDrive(row!);
}

export async function deleteDriveRecord(id: string) {
  await run("DELETE FROM drives WHERE id = ?", [id]);
}

export function mapReport(row: Row): IssueReport {
  return {
    id: String(row.id),
    code: String(row.code),
    villa: String(row.villa),
    userId: String(row.user_id),
    userName: String(row.user_name ?? ""),
    category: (row.category ?? "bug") as IssueReport["category"],
    message: String(row.message ?? ""),
    page: String(row.page ?? ""),
    status: (row.status ?? "open") as IssueReport["status"],
    snapshotUrl: row.snapshot ? String(row.snapshot) : undefined,
    context: parseJson<IssueReport["context"]>(row.context, undefined as never),
    replies: parseJson<IssueReport["replies"]>(row.replies, []),
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
  };
}

export async function listReports() {
  const result = await rows<Row>("SELECT * FROM reports ORDER BY created_at DESC");
  return result.map(mapReport);
}

export async function nextReportCode() {
  const row = await one<Row>("SELECT COUNT(*) AS total FROM reports");
  const total = Number(row?.total ?? 0);
  return `AR-${2400 + total + 1}`;
}

export async function insertReport(input: Omit<IssueReport, "id" | "code" | "createdAt" | "replies">) {
  const id = newId();
  const code = await nextReportCode();
  await run(
    `INSERT INTO reports (id, code, villa, user_id, user_name, category, message, page, status, snapshot, context, replies)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, JSON_ARRAY())`,
    [
      id,
      code,
      input.villa,
      input.userId,
      input.userName,
      input.category,
      input.message,
      input.page,
      input.status ?? "open",
      input.snapshotUrl ?? null,
      JSON.stringify(input.context ?? {}),
    ],
  );
  const row = await one<Row>("SELECT * FROM reports WHERE id = ?", [id]);
  return mapReport(row!);
}

export async function getReport(id: string) {
  const row = await one<Row>("SELECT * FROM reports WHERE id = ?", [id]);
  return row ? mapReport(row) : null;
}

export async function updateReportRecord(
  id: string,
  patch: { replies?: IssueReport["replies"]; status?: IssueReport["status"] },
) {
  const current = await getReport(id);
  if (!current) return null;
  const replies = patch.replies ?? current.replies;
  const status = patch.status ?? current.status;
  await run("UPDATE reports SET replies = ?, status = ? WHERE id = ?", [JSON.stringify(replies), status, id]);
  return getReport(id);
}

export async function getSettings(): Promise<SocietySettings> {
  const row = await one<Row>("SELECT data FROM settings WHERE id = 1");
  return { ...DEFAULT_SETTINGS, ...parseJson<Partial<SocietySettings>>(row?.data, {}) };
}

export async function saveSettingsRecord(patch: Partial<SocietySettings>): Promise<SocietySettings> {
  const next = { ...(await getSettings()), ...patch };
  await run("INSERT INTO settings (id, data) VALUES (1, ?) ON DUPLICATE KEY UPDATE data = VALUES(data), updated_at = NOW()", [
    JSON.stringify(next),
  ]);
  return next;
}

export function mapAudit(row: Row): AuditEntry {
  return {
    id: String(row.id),
    at: iso(row.at) ?? new Date().toISOString(),
    actorId: String(row.actor_id ?? ""),
    actorName: String(row.actor_name ?? ""),
    action: String(row.action ?? ""),
    target: String(row.target ?? ""),
    meta: row.meta ? String(row.meta) : undefined,
  };
}

export async function listAudit() {
  const result = await rows<Row>("SELECT * FROM audit ORDER BY at DESC LIMIT 300");
  return result.map(mapAudit);
}

export async function logAuditRecord(entry: Omit<AuditEntry, "id" | "at">) {
  await run("INSERT INTO audit (id, actor_id, actor_name, action, target, meta) VALUES (?, ?, ?, ?, ?, ?)", [
    newId(),
    entry.actorId,
    entry.actorName,
    entry.action,
    entry.target,
    entry.meta ?? null,
  ]);
}

/** Years that already have at least one non-rejected payment on record. */
export async function yearsWithPayments(): Promise<Set<number>> {
  const result = await rows<Row>("SELECT periods FROM payments WHERE status <> 'rejected'");
  const years = new Set<number>();
  for (const row of result) {
    for (const period of parseJson<Period[]>(row.periods, [])) {
      if (Number.isInteger(period?.year)) years.add(period.year);
    }
  }
  return years;
}

/**
 * A payment must cover exactly one year, and that year must be open for payment.
 * Returns an error message, or null when the periods are fine.
 */
export function checkPaymentPeriods(periods: Period[], allowedYears: number[]): string | null {
  if (!periods.length) return "Select at least one month.";
  const years = new Set(periods.map((period) => period.year));
  if (years.size > 1) {
    return "One payment can cover a single year. Please pay each year separately.";
  }
  const [year] = [...years];
  if (allowedYears.length && !allowedYears.includes(year)) {
    return `Payment for ${year} is not open yet. Please contact the society office.`;
  }
  return null;
}

/** True when the villa already has a non-rejected payment covering any of these months. */
export async function periodClash(villa: string, periods: Period[], ignoreId?: string) {
  if (!periods.length) return null;
  const existing = await rows<Row>(
    `SELECT id, periods FROM payments WHERE villa = ? AND kind = 'maintenance' AND status <> 'rejected'${ignoreId ? " AND id <> ?" : ""}`,
    ignoreId ? [villa, ignoreId] : [villa],
  );
  const keys = new Set(periods.map((p) => `${p.year}-${p.month}`));
  for (const row of existing) {
    const list = parseJson<Period[]>(row.periods, []);
    const clash = list.find((p) => keys.has(`${p.year}-${p.month}`));
    if (clash) return clash;
  }
  return null;
}

export async function tidExists(tid: string, ignoreId?: string) {
  if (!tid) return false;
  const row = await one<Row>("SELECT id FROM payments WHERE tid = ? LIMIT 1", [tid]);
  if (!row) return false;
  return String(row.id) !== ignoreId;
}
