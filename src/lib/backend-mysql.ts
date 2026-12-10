"use client";

import { AppError, type Backend, type PaymentInput } from "./backend";
import type {
  ActiveSessionAdmin,
  AuditEntry,
  Drive,
  GatewayStatus,
  IssueReport,
  Payment,
  SessionOverview,
  SocietySettings,
  User,
} from "./types";

interface RpcResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: string;
}

async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/rpc", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, payload }),
    });
  } catch {
    throw new AppError("network", "Cannot reach the server. Check your connection and try again.");
  }

  let body: RpcResponse<T> | null = null;
  try {
    body = (await response.json()) as RpcResponse<T>;
  } catch {
    body = null;
  }

  if (!response.ok || !body?.ok) {
    throw new AppError(body?.code ?? "server_error", body?.error ?? "Something went wrong. Please try again.");
  }
  return body.data as T;
}

/**
 * Production data layer — every call is an authenticated request to the server,
 * which owns the MySQL database. Nothing sensitive lives in the browser.
 */
export const mysqlBackend: Backend = {
  mode: "mysql",

  signIn(identifier, password) {
    return call<User>("auth.signIn", { identifier, password });
  },

  async signOut() {
    await call<boolean>("auth.signOut");
  },

  restore() {
    return call<User | null>("auth.restore");
  },

  async requestPasswordReset(email) {
    await call<boolean>("auth.requestPasswordReset", { email });
  },

  async resetPassword(token, password) {
    await call<boolean>("auth.resetPassword", { token, password });
  },

  async changePassword(current, next) {
    await call<boolean>("auth.changePassword", { current, next });
  },

  checkEmailAvailable(email) {
    return call<boolean>("auth.emailAvailable", { email });
  },

  listUsers() {
    return call<User[]>("users.list");
  },

  getUser(id) {
    return call<User | null>("users.get", { id });
  },

  findUserByIdentifier(identifier) {
    return call<User | null>("users.find", { identifier });
  },

  saveUser(user) {
    return call<User>("users.save", { user });
  },

  createVillaLogin(input) {
    return call<User>("users.create", input);
  },

  updateProfile(id, patch) {
    return call<User>("users.updateProfile", { id, patch });
  },

  setUserPassword(id, password) {
    return call<boolean>("users.setPassword", { id, password });
  },

  listVillas() {
    return call<{ villa: string; ownerName: string; extraVehicles: number; vehicles: string[]; billingFrom: string | null }[]>(
      "villas.list",
    );
  },

  updateVilla(villa, patch) {
    return call<{ villa: string; ownerName: string; extraVehicles: number; vehicles: string[] }>("villas.update", {
      villa,
      patch,
    });
  },

  listPayments() {
    return call<Payment[]>("payments.list");
  },

  createPayment(input) {
    return call<Payment>("payments.create", { input });
  },

  bulkCreatePayments(inputs: PaymentInput[]) {
    return call<number>("payments.bulkCreate", { inputs });
  },

  updatePayment(id, patch) {
    return call<Payment>("payments.update", { id, patch });
  },

  async deletePayment(id) {
    await call<boolean>("payments.delete", { id });
  },

  listDrives() {
    return call<Drive[]>("drives.list");
  },

  saveDrive(drive) {
    return call<Drive>("drives.save", { drive });
  },

  async deleteDrive(id) {
    await call<boolean>("drives.delete", { id });
  },

  listReports() {
    return call<IssueReport[]>("reports.list");
  },

  createReport(input) {
    return call<IssueReport>("reports.create", {
      input: {
        category: input.category,
        message: input.message,
        page: input.page,
        snapshot: input.snapshot,
        context: input.context,
      },
    });
  },

  replyToReport(id, reply, status) {
    return call<IssueReport>("reports.reply", { id, reply, status });
  },

  getGateway() {
    return call<GatewayStatus>("gateway.get");
  },

  saveGateway(patch) {
    return call<GatewayStatus>("gateway.save", patch);
  },

  testGateway() {
    return call<GatewayStatus>("gateway.test");
  },

  clearGateway() {
    return call<GatewayStatus>("gateway.clear");
  },

  listSessions() {
    return call<SessionOverview>("sessions.list");
  },

  revokeSession(id, userId) {
    return call<{ current: boolean }>("sessions.revoke", { id, userId });
  },

  revokeOtherSessions() {
    return call<number>("sessions.revokeOthers");
  },

  blockSession(id, userId) {
    return call<boolean>("sessions.block", { id, userId });
  },

  unblockDevice(id, userId) {
    return call<boolean>("sessions.unblock", { id, userId });
  },

  listAllSessions() {
    return call<ActiveSessionAdmin[]>("sessions.all");
  },

  getSettings() {
    return call<SocietySettings>("settings.get");
  },

  saveSettings(patch) {
    return call<SocietySettings>("settings.save", { patch });
  },

  async uploadProof(file, path) {
    const body = new FormData();
    body.append("file", file);
    body.append("path", path);
    const response = await fetch("/api/uploads", { method: "POST", body, credentials: "same-origin" });
    const json = (await response.json().catch(() => null)) as
      | { ok: boolean; data?: { url: string; path: string }; error?: string }
      | null;
    if (!response.ok || !json?.ok || !json.data) {
      throw new AppError("upload_failed", json?.error ?? "Could not upload the image. Please try again.");
    }
    return json.data;
  },

  listAudit() {
    return call<AuditEntry[]>("audit.list");
  },

  async logAudit(entry) {
    await call<boolean>("audit.log", { entry });
  },
};

/** Server revision number — the client watches it to refresh every account live. */
export async function liveRevision(): Promise<number> {
  return call<number>("live.revision");
}
