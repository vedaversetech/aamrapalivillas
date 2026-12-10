import "server-only";
import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { one, run } from "./db";
import type { Role, User } from "../types";

const scrypt = promisify(scryptCallback);

export const SESSION_COOKIE = "amrapali_session";
const SESSION_DAYS = 7;

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, salt, hash] = String(stored ?? "").split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(hash, "hex");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

export function newToken() {
  return randomBytes(32).toString("hex");
}

export function newId() {
  return randomUUID();
}

export interface SessionUser extends User {
  sessionToken: string;
}

export async function createSession(userId: string) {
  const token = newToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await run("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)", [
    token,
    userId,
    expires.toISOString().slice(0, 19).replace("T", " "),
  ]);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return token;
}

export async function setPassword(userId: string, passwordHash: string) {
  await run("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, userId]);
}

export async function updateLastLogin(userId: string) {
  await run("UPDATE users SET last_login_at = NOW() WHERE id = ?", [userId]);
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await run("DELETE FROM sessions WHERE token = ?", [token]);
  jar.delete(SESSION_COOKIE);
}

export async function sessionToken() {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? null;
}

/** Sliding expiry: every authenticated request pushes the window forward. */
export async function touchSession(token: string) {
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await run("UPDATE sessions SET expires_at = ? WHERE token = ?", [
    expires.toISOString().slice(0, 19).replace("T", " "),
    token,
  ]);
}

export interface SessionRow {
  token: string;
  user_id: string;
  expires_at: string;
}

export async function activeSession(token: string) {
  const row = await one<SessionRow>("SELECT token, user_id, expires_at FROM sessions WHERE token = ?", [token]);
  if (!row) return null;
  if (new Date(row.expires_at.replace(" ", "T")).getTime() < Date.now()) {
    await run("DELETE FROM sessions WHERE token = ?", [token]);
    return null;
  }
  return row;
}

export const ROLE_RANK: Record<Role, number> = { owner: 0, coordinator: 1, manager: 2, admin: 3 };

export function atLeast(role: Role | undefined, minimum: Role) {
  if (!role) return false;
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}
