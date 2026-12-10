"use client";

import villas from "@/data/villas.json";
import seedPayments from "@/data/seed-payments.json";
import { DEFAULT_SETTINGS, DEMO_LOGIN, MAX_MOBILES } from "./config";
import { AppError, ERRORS, type Backend, type PaymentInput } from "./backend";
import { localSessionOverview } from "./session-info";
import { uid } from "./utils";
import type {
  AuditEntry,
  Drive,
  IssueReport,
  Payment,
  SocietySettings,
  User,
} from "./types";

const DB_KEY = "amrapali.portal.db.v1";
const SESSION_KEY = "amrapali.portal.session.v1";
const SESSION_DAYS = 7;

interface DemoDB {
  version: number;
  users: User[];
  credentials: Record<string, string>;
  payments: Payment[];
  drives: Drive[];
  reports: IssueReport[];
  audit: AuditEntry[];
  settings: SocietySettings;
}

let cache: DemoDB | null = null;
const objectUrls = new Map<string, string>();

async function hash(password: string, salt = "amrapali-demo") {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function readRaw(): DemoDB | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(DB_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DemoDB;
  } catch {
    return null;
  }
}

async function seed(): Promise<DemoDB> {
  const now = new Date().toISOString();
  const users: User[] = (villas as { number: string; name: string }[]).map((villa) => {
    const isAdmin = villa.number === "25";
    return {
      id: `u-${villa.number.replace("/", "_")}`,
      villa: villa.number,
      ownerName: villa.name,
      email: isAdmin ? DEMO_LOGIN.admin.email : `villa${villa.number.replace("/", "")}@amrapali.local`,
      mobiles: [],
      role: isAdmin ? "admin" : "owner",
      active: true,
      createdAt: now,
    };
  });

  const credentials: Record<string, string> = {};
  await Promise.all(
    users.map(async (user) => {
      credentials[user.id] = await hash(DEMO_LOGIN.admin.password);
    }),
  );

  const payments: Payment[] = (seedPayments as {
    villa: string;
    name: string;
    email: string;
    periods: [number, number][];
    amount: number;
    paidOn: string;
    mode: string;
    tid: string;
  }[]).map((row, index) => ({
    id: `mig-${index}`,
    villa: row.villa,
    ownerName: row.name,
    email: row.email,
    kind: "maintenance",
    periods: row.periods.map(([year, month]) => ({ year, month })),
    amount: row.amount,
    paidOn: row.paidOn,
    mode: (["UPI", "IMPS", "NEFT", "RTGS", "Cheque", "Cash"].includes(row.mode)
      ? row.mode
      : "UPI") as Payment["mode"],
    tid: row.tid,
    status: "verified",
    source: "migration",
    createdAt: `${row.paidOn}T10:00:00.000Z`,
  }));

  const demoPending: Payment[] = [
    {
      id: "demo-pending-1",
      villa: "16",
      ownerName: "Mr. Dhaval Parmar",
      email: "villa16@amrapali.local",
      kind: "maintenance",
      periods: [{ year: 2026, month: 12 }],
      amount: 1200,
      paidOn: "2026-12-08",
      mode: "UPI",
      tid: "481200072615",
      note: "Paid from my father's account.",
      status: "pending",
      source: "portal",
      createdAt: "2026-12-08T12:10:00.000Z",
    },
    {
      id: "demo-pending-2",
      villa: "30",
      ownerName: "Mr. Umanath Chaudhary",
      email: "villa30@amrapali.local",
      kind: "maintenance",
      periods: [{ year: 2026, month: 12 }],
      amount: 1200,
      paidOn: "2026-12-09",
      mode: "IMPS",
      tid: "Y2M134491558251199",
      status: "pending",
      source: "portal",
      createdAt: "2026-12-09T06:45:00.000Z",
    },
    {
      id: "demo-pending-3",
      villa: "37",
      ownerName: "Mr. Dhruval Upadhyay",
      email: "villa37@amrapali.local",
      kind: "maintenance",
      periods: [{ year: 2026, month: 12 }],
      amount: 1350,
      paidOn: "2026-12-09",
      mode: "NEFT",
      tid: "675526809939",
      note: "Includes ₹150 towards the lift drive.",
      status: "pending",
      source: "portal",
      createdAt: "2026-12-09T08:05:00.000Z",
    },
  ];

  const drives: Drive[] = [
    {
      id: "drive-ganesh-2026",
      title: "Ganesh Chaturthi Celebration",
      description: "Idol, decoration, prasad and visarjan arrangements for the society mandap.",
      kind: "festival",
      amount: 500,
      flexibleAmount: true,
      dueDate: "2026-09-14",
      emoji: "🪔",
      active: true,
      createdBy: "u-25",
      createdAt: "2026-08-20T06:00:00.000Z",
    },
    {
      id: "drive-lift-amc",
      title: "Lift AMC Renewal",
      description: "Annual maintenance contract for the common lift — split equally across villas.",
      kind: "special",
      amount: 850,
      flexibleAmount: false,
      dueDate: "2027-01-31",
      emoji: "🛗",
      active: true,
      createdBy: "u-25",
      createdAt: "2026-11-28T06:00:00.000Z",
    },
  ];

  const ganeshContributors = ["2", "5", "9", "12", "17", "19", "24", "28", "33", "41", "46", "48"];
  const drivePayments: Payment[] = ganeshContributors.map((villa, index) => ({
    id: `demo-drive-${index}`,
    villa,
    ownerName: villas.find((v) => v.number === villa)?.name ?? "",
    email: `villa${villa.replace("/", "")}@amrapali.local`,
    kind: "drive",
    driveId: "drive-ganesh-2026",
    periods: [],
    amount: index % 4 === 0 ? 1000 : 500,
    paidOn: "2026-09-02",
    mode: "UPI",
    tid: `91000${String(index).padStart(6, "0")}`,
    status: "verified",
    source: "portal",
    createdAt: "2026-09-02T09:00:00.000Z",
  }));

  const reports: IssueReport[] = [
    {
      id: "rep-demo-1",
      code: "AR-2401",
      villa: "17",
      userId: "u-17",
      userName: "Mr. Prajesh Patel",
      category: "bug",
      message: "Receipt download button did nothing on my iPhone.",
      page: "/payments",
      status: "in_progress",
      context: { viewport: "390x844", theme: "system" },
      replies: [
        {
          id: "r1",
          authorId: "u-25",
          authorName: "Mr. Bhaskar Patel",
          authorRole: "admin",
          message: "Thanks for reporting — fix is going out this week.",
          at: "2026-12-06T09:30:00.000Z",
        },
      ],
      createdAt: "2026-12-05T18:20:00.000Z",
    },
  ];

  const db: DemoDB = {
    version: 2,
    users,
    credentials,
    payments: [...demoPending, ...drivePayments, ...payments],
    drives,
    reports,
    audit: [],
    settings: { ...DEFAULT_SETTINGS },
  };
  return db;
}

async function getDb(): Promise<DemoDB> {
  if (cache) return cache;
  const existing = readRaw();
  if (existing && existing.version === 2) {
    cache = existing;
    return cache;
  }
  cache = await seed();
  persist();
  return cache;
}

function persist() {
  if (!cache || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(cache));
  } catch {
    // Storage full — drop demo proof images to keep the app working.
    cache.payments = cache.payments.map((p) => ({ ...p, proofUrl: undefined }));
    try {
      window.localStorage.setItem(DB_KEY, JSON.stringify(cache));
    } catch {
      /* ignore */
    }
  }
}

function delay(ms = 320) {
  return new Promise((resolve) => setTimeout(resolve, ms + Math.random() * 180));
}

function normaliseTid(tid: string) {
  return tid.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

function requireUser(db: DemoDB, id: string) {
  const user = db.users.find((u) => u.id === id);
  if (!user) throw new AppError("not_found", "Account not found.");
  return user;
}

function readSession() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as { userId: string; token: string; expiresAt: number }) : null;
  } catch {
    return null;
  }
}

function writeSession(userId: string) {
  if (typeof window === "undefined") return;
  const session = {
    userId,
    token: uid("t_"),
    expiresAt: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  };
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export const demoBackend: Backend = {
  mode: "demo",

  async signIn(identifier, password) {
    await delay(420);
    const db = await getDb();
    const needle = identifier.trim().toLowerCase();
    const digits = needle.replace(/\D/g, "").slice(-10);
    const user = db.users.find(
      (u) =>
        u.email.toLowerCase() === needle ||
        (digits.length === 10 && u.mobiles.some((m) => m.replace(/\D/g, "").endsWith(digits))),
    );
    if (!user) throw new AppError("invalid", ERRORS.invalidCredentials);
    if (!user.active) throw new AppError("inactive", ERRORS.inactive);
    const hashed = await hash(password);
    if (db.credentials[user.id] !== hashed) throw new AppError("invalid", ERRORS.invalidCredentials);
    user.lastLoginAt = new Date().toISOString();
    persist();
    writeSession(user.id);
    return user;
  },

  async signOut() {
    if (typeof window !== "undefined") window.localStorage.removeItem(SESSION_KEY);
  },

  async restore() {
    const session = readSession();
    if (!session) return null;
    if (session.expiresAt < Date.now()) {
      if (typeof window !== "undefined") window.localStorage.removeItem(SESSION_KEY);
      return null;
    }
    const db = await getDb();
    const user = db.users.find((u) => u.id === session.userId);
    if (!user || !user.active) return null;
    writeSession(user.id);
    return user;
  },

  async requestPasswordReset() {
    await delay(500);
  },

  async resetPassword() {
    await delay(400);
    throw new AppError("demo_only", "Password reset emails need Firebase mode. Use the demo password instead.");
  },

  async changePassword(current, next) {
    await delay(450);
    const db = await getDb();
    const session = readSession();
    if (!session) throw new AppError("auth", "Please sign in again.");
    const hashed = await hash(current);
    if (db.credentials[session.userId] !== hashed) throw new AppError("invalid", "Current password is incorrect.");
    db.credentials[session.userId] = await hash(next);
    persist();
  },

  async checkEmailAvailable(email) {
    const db = await getDb();
    return !db.users.some((u) => u.email.toLowerCase() === email.toLowerCase());
  },

  async listUsers() {
    await delay(180);
    return (await getDb()).users;
  },

  async getUser(id) {
    const db = await getDb();
    return db.users.find((u) => u.id === id) ?? null;
  },

  async findUserByIdentifier(identifier) {
    const db = await getDb();
    const needle = identifier.trim().toLowerCase();
    return db.users.find((u) => u.email.toLowerCase() === needle) ?? null;
  },

  async saveUser(user) {
    await delay(200);
    const db = await getDb();
    const index = db.users.findIndex((u) => u.id === user.id);
    if (index >= 0) db.users[index] = user;
    else db.users.push(user);
    persist();
    return user;
  },

  async setUserPassword() {
    throw new AppError("unsupported", "Resetting someone else's password needs the live server.");
  },

  async createVillaLogin() {
    throw new AppError("unsupported", "Creating logins needs the live server.");
  },

  async listVillas() {
    return Promise.resolve(
      (villas as { number: string; name: string }[]).map((villa) => ({
        villa: villa.number,
        ownerName: villa.name,
        extraVehicles: 0,
        vehicles: [] as string[],
        billingFrom: null,
      })),
    );
  },

  async updateVilla(villa, patch) {
    await delay(220);
    const db = await getDb();
    const user = db.users.find((u) => u.villa === villa);
    if (!user) throw new AppError("not_found", "Villa not found.");
    if (patch.ownerName !== undefined) user.ownerName = patch.ownerName;
    if (patch.extraVehicles !== undefined) user.extraVehicles = Math.max(0, Math.min(9, patch.extraVehicles));
    if (patch.vehicles !== undefined) user.vehicles = patch.vehicles;
    persist();
    return {
      villa: user.villa,
      ownerName: user.ownerName,
      extraVehicles: user.extraVehicles ?? 0,
      vehicles: user.vehicles ?? [],
    };
  },

  async updateProfile(id, patch) {
    await delay(350);
    const db = await getDb();
    const user = requireUser(db, id);
    if (patch.mobiles.length > MAX_MOBILES) throw new AppError("mobiles", `Up to ${MAX_MOBILES} mobile numbers allowed.`);
    const emailTaken = db.users.some(
      (u) => u.id !== id && u.email.toLowerCase() === patch.email.toLowerCase(),
    );
    if (emailTaken) throw new AppError("email_taken", ERRORS.emailTaken);
    user.email = patch.email;
    user.mobiles = patch.mobiles;
    persist();
    return user;
  },

  async listPayments() {
    await delay(260);
    return [...(await getDb()).payments].sort((a, b) => b.paidOn.localeCompare(a.paidOn));
  },

  async createPayment(input: PaymentInput) {
    await delay(700);
    const db = await getDb();
    const tid = normaliseTid(input.tid);
    if (db.payments.some((p) => p.status !== "rejected" && normaliseTid(p.tid) === tid)) {
      throw new AppError("duplicate_tid", ERRORS.duplicateTid);
    }
    if (input.kind === "maintenance") {
      const clash = db.payments.some(
        (p) =>
          p.kind === "maintenance" &&
          p.villa === input.villa &&
          p.status !== "rejected" &&
          p.periods.some((period) =>
            input.periods.some((p2) => p2.year === period.year && p2.month === period.month),
          ),
      );
      if (clash) throw new AppError("duplicate_period", ERRORS.duplicatePeriod);
    }
    const payment: Payment = {
      id: uid("p_"),
      villa: input.villa,
      ownerName: input.ownerName,
      email: input.email,
      kind: input.kind,
      driveId: input.driveId,
      periods: input.periods,
      amount: input.amount,
      paidOn: input.paidOn,
      mode: input.mode,
      tid,
      note: input.note,
      proofUrl: input.proofUrl,
      proofPath: input.proofPath,
      status: "pending",
      source: input.source ?? "portal",
      createdAt: new Date().toISOString(),
    };
    db.payments.unshift(payment);
    persist();
    return payment;
  },

  async bulkCreatePayments(inputs) {
    await delay(300);
    const db = await getDb();
    const seen = new Set(
      db.payments.filter((p) => p.status !== "rejected").map((p) => normaliseTid(p.tid)),
    );
    let created = 0;
    for (const input of inputs) {
      const tid = normaliseTid(input.tid);
      if (seen.has(tid)) continue;
      seen.add(tid);
      db.payments.push({
        id: uid("mig_"),
        villa: input.villa,
        ownerName: input.ownerName,
        email: input.email,
        kind: input.kind,
        driveId: input.driveId,
        periods: input.periods,
        amount: input.amount,
        paidOn: input.paidOn,
        mode: input.mode,
        tid,
        proofUrl: input.proofUrl,
        proofPath: input.proofPath,
        status: "verified",
        source: input.source ?? "migration",
        createdAt: new Date().toISOString(),
      });
      created++;
    }
    db.payments.sort((a, b) => b.paidOn.localeCompare(a.paidOn));
    persist();
    return created;
  },

  async updatePayment(id, patch) {
    await delay(260);
    const db = await getDb();
    const index = db.payments.findIndex((p) => p.id === id);
    if (index < 0) throw new AppError("not_found", "Payment not found.");
    db.payments[index] = { ...db.payments[index], ...patch };
    persist();
    return db.payments[index];
  },

  async deletePayment(id) {
    await delay(200);
    const db = await getDb();
    db.payments = db.payments.filter((p) => p.id !== id);
    persist();
  },

  async listDrives() {
    await delay(200);
    return (await getDb()).drives;
  },

  async saveDrive(drive) {
    await delay(250);
    const db = await getDb();
    const index = db.drives.findIndex((d) => d.id === drive.id);
    if (index >= 0) db.drives[index] = drive;
    else db.drives.unshift(drive);
    persist();
    return drive;
  },

  async deleteDrive(id) {
    await delay(200);
    const db = await getDb();
    db.drives = db.drives.filter((d) => d.id !== id);
    persist();
  },

  async listReports() {
    await delay(200);
    return [...(await getDb()).reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async createReport({ user, category, message, page, snapshot, context }) {
    await delay(600);
    const db = await getDb();
    const report: IssueReport = {
      id: uid("rep_"),
      code: `AR-${String(2400 + db.reports.length + 1)}`,
      villa: user.villa,
      userId: user.id,
      userName: user.ownerName,
      category,
      message,
      page,
      status: "open",
      snapshotUrl: snapshot ?? undefined,
      context,
      replies: [],
      createdAt: new Date().toISOString(),
    };
    db.reports.unshift(report);
    persist();
    return report;
  },

  async replyToReport(id, reply, status) {
    await delay(320);
    const db = await getDb();
    const report = db.reports.find((r) => r.id === id);
    if (!report) throw new AppError("not_found", "Report not found.");
    report.replies.push(reply);
    if (status) report.status = status;
    persist();
    return report;
  },

  async getGateway() {
    return {
      provider: "razorpay" as const,
      configured: false,
      enabled: false,
      testMode: false,
      source: "none" as const,
      keyIdMasked: "",
      webhookConfigured: false,
    };
  },

  async saveGateway() {
    throw new AppError("unsupported", "Gateway settings are managed on the live server.");
  },

  async testGateway() {
    throw new AppError("unsupported", "Gateway settings are managed on the live server.");
  },

  async clearGateway() {
    throw new AppError("unsupported", "Gateway settings are managed on the live server.");
  },

  async listSessions() {
    // Demo mode keeps everything in this browser, so the only session that
    // exists is the one on this device.
    return localSessionOverview();
  },

  async revokeSession() {
    throw new AppError("unsupported", "Device control is only available on the live server.");
  },

  async revokeOtherSessions() {
    return 0;
  },

  async blockSession() {
    throw new AppError("unsupported", "Device control is only available on the live server.");
  },

  async unblockDevice() {
    throw new AppError("unsupported", "Device control is only available on the live server.");
  },

  async listAllSessions() {
    return [];
  },

  async getSettings() {
    const db = await getDb();
    // Older local databases predate new settings keys — merge the defaults in.
    return { ...DEFAULT_SETTINGS, ...db.settings };
  },

  async saveSettings(patch) {
    await delay(200);
    const db = await getDb();
    db.settings = { ...db.settings, ...patch };
    persist();
    return db.settings;
  },

  async uploadProof(file, path) {
    await delay(500);
    const url = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Could not read the file"));
      reader.readAsDataURL(file);
    });
    objectUrls.set(path, url);
    return { url, path };
  },

  async listAudit() {
    const db = await getDb();
    return [...db.audit].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200);
  },

  async logAudit(entry: Omit<AuditEntry, "id" | "at">) {
    const db = await getDb();
    db.audit.unshift({ ...entry, id: uid("a_"), at: new Date().toISOString() });
    db.audit = db.audit.slice(0, 500);
    persist();
  },

  async resetDemoData() {
    cache = null;
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(DB_KEY);
      window.localStorage.removeItem(SESSION_KEY);
    }
  },
};
