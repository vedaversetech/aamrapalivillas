"use client";

/**
 * Firebase adapter. Enabled with NEXT_PUBLIC_DATA_MODE=firebase.
 * Requires Firebase Auth (email/password), Firestore and Storage to be enabled
 * on the project, plus the security rules in `firebase/firestore.rules`.
 */

import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  confirmPasswordReset,
  EmailAuthProvider,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updatePassword,
  updateEmail,
  type Auth,
} from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit as fbLimit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import { getDownloadURL, getStorage, ref as storageRef, uploadBytes, type FirebaseStorage } from "firebase/storage";
import villasSeed from "@/data/villas.json";
import { DEFAULT_SETTINGS, MAX_MOBILES } from "./config";
import { AppError, ERRORS, type Backend, type PaymentInput } from "./backend";
import { localSessionOverview } from "./session-info";
import type {
  AuditEntry,
  Drive,
  IssueReport,
  Payment,
  SocietySettings,
  User,
} from "./types";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

let cached: { app: FirebaseApp; auth: Auth; db: Firestore; storage: FirebaseStorage } | null = null;

function ctx() {
  if (!cached) {
    if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
      throw new AppError("config", "Firebase is not configured. Add the NEXT_PUBLIC_FIREBASE_* environment variables.");
    }
    const app = getApps()[0] ?? initializeApp(firebaseConfig);
    cached = {
      app,
      auth: getAuth(app),
      db: getFirestore(app),
      storage: getStorage(app),
    };
  }
  return cached;
}

function toUser(id: string, data: Record<string, unknown>): User {
  return {
    id,
    villa: String(data.villa ?? ""),
    ownerName: String(data.ownerName ?? ""),
    email: String(data.email ?? ""),
    mobiles: Array.isArray(data.mobiles) ? (data.mobiles as string[]) : [],
    role: (data.role as User["role"]) ?? "owner",
    active: data.active !== false,
    createdAt: String(data.createdAt ?? new Date().toISOString()),
    lastLoginAt: data.lastLoginAt ? String(data.lastLoginAt) : undefined,
  };
}

function toPayment(id: string, data: Record<string, unknown>): Payment {
  return {
    id,
    villa: String(data.villa ?? ""),
    ownerName: String(data.ownerName ?? ""),
    email: String(data.email ?? ""),
    kind: (data.kind as Payment["kind"]) ?? "maintenance",
    driveId: data.driveId ? String(data.driveId) : undefined,
    periods: (data.periods as Payment["periods"]) ?? [],
    amount: Number(data.amount ?? 0),
    paidOn: String(data.paidOn ?? ""),
    mode: (data.mode as Payment["mode"]) ?? "UPI",
    tid: String(data.tid ?? ""),
    proofUrl: data.proofUrl ? String(data.proofUrl) : undefined,
    proofPath: data.proofPath ? String(data.proofPath) : undefined,
    status: (data.status as Payment["status"]) ?? "pending",
    note: data.note ? String(data.note) : undefined,
    rejectReason: data.rejectReason ? String(data.rejectReason) : undefined,
    reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
    reviewedAt: data.reviewedAt ? String(data.reviewedAt) : undefined,
    source: (data.source as Payment["source"]) ?? "portal",
    createdAt: String(data.createdAt ?? new Date().toISOString()),
  };
}

async function readAll<T>(path: string, mapper: (id: string, data: Record<string, unknown>) => T, order?: string) {
  const { db } = ctx();
  const ref = collection(db, path);
  const snap = await getDocs(order ? query(ref, orderBy(order, "desc")) : ref);
  return snap.docs.map((d) => mapper(d.id, d.data() as Record<string, unknown>));
}

async function requireCurrentUser(): Promise<User> {
  const { auth } = ctx();
  const current = auth.currentUser;
  if (!current) throw new AppError("auth", "Your session expired. Please sign in again.");
  const snap = await getDoc(doc(ctx().db, "users", current.uid));
  if (!snap.exists()) throw new AppError("profile", "No villa profile is linked to this account yet.");
  return toUser(snap.id, snap.data() as Record<string, unknown>);
}

async function mobileSignIn(auth: Auth, identifier: string, password: string) {
  const res = await fetch("/api/auth/mobile-login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  if (res.status === 501) {
    throw new AppError(
      "mobile_setup",
      "Signing in with a mobile number needs the server setup. Use your email address instead.",
    );
  }
  if (!res.ok) throw new AppError("invalid", ERRORS.invalidCredentials);
  const data = (await res.json()) as { token?: string };
  if (!data.token) throw new AppError("invalid", ERRORS.invalidCredentials);
  return signInWithCustomToken(auth, data.token);
}

export const firebaseBackend: Backend = {
  mode: "firebase",

  async signIn(identifier, password) {
    const { auth } = ctx();
    try {
      const cred = identifier.includes("@")
        ? await signInWithEmailAndPassword(auth, identifier.trim().toLowerCase(), password)
        : await mobileSignIn(auth, identifier, password);
      const snap = await getDoc(doc(ctx().db, "users", cred.user.uid));
      if (!snap.exists()) throw new AppError("profile", "No villa profile is linked to this account yet.");
      const user = toUser(snap.id, snap.data() as Record<string, unknown>);
      if (!user.active) throw new AppError("inactive", ERRORS.inactive);
      await updateDoc(doc(ctx().db, "users", cred.user.uid), { lastLoginAt: new Date().toISOString() });
      return user;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("invalid", ERRORS.invalidCredentials);
    }
  },

  async signOut() {
    await fbSignOut(ctx().auth);
  },

  async restore() {
    const { auth } = ctx();
    const current = await new Promise<import("firebase/auth").User | null>((resolve) => {
      const stop = onAuthStateChanged(auth, (user) => {
        stop();
        resolve(user);
      });
    });
    if (!current) return null;
    const snap = await getDoc(doc(ctx().db, "users", current.uid));
    if (!snap.exists()) return null;
    const user = toUser(snap.id, snap.data() as Record<string, unknown>);
    return user.active ? user : null;
  },

  async requestPasswordReset(email) {
    await sendPasswordResetEmail(ctx().auth, email.trim().toLowerCase(), {
      url: `${window.location.origin}/login`,
    });
  },

  async resetPassword(token, password) {
    await confirmPasswordReset(ctx().auth, token, password);
  },

  async changePassword(current, next) {
    const { auth } = ctx();
    const user = auth.currentUser;
    if (!user || !user.email) throw new AppError("auth", "Please sign in again.");
    const credential = EmailAuthProvider.credential(user.email, current);
    try {
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, next);
    } catch {
      throw new AppError("invalid", "Current password is incorrect.");
    }
  },

  async checkEmailAvailable(email) {
    const res = await fetch("/api/auth/email-available", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) return true;
    const data = (await res.json()) as { available?: boolean };
    return data.available !== false;
  },

  async listUsers() {
    return readAll("users", toUser);
  },

  async getUser(id) {
    const snap = await getDoc(doc(ctx().db, "users", id));
    return snap.exists() ? toUser(snap.id, snap.data() as Record<string, unknown>) : null;
  },

  async findUserByIdentifier(identifier) {
    const { db } = ctx();
    const email = identifier.trim().toLowerCase();
    const snap = await getDocs(query(collection(db, "users"), where("email", "==", email), fbLimit(1)));
    if (!snap.empty) return toUser(snap.docs[0].id, snap.docs[0].data() as Record<string, unknown>);
    const digits = identifier.replace(/\D/g, "").slice(-10);
    const byMobile = await getDocs(
      query(collection(db, "users"), where("mobiles", "array-contains", digits), fbLimit(1)),
    );
    if (!byMobile.empty) return toUser(byMobile.docs[0].id, byMobile.docs[0].data() as Record<string, unknown>);
    return null;
  },

  async saveUser(user) {
    await setDoc(doc(ctx().db, "users", user.id), { ...user }, { merge: true });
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
      (villasSeed as { number: string; name: string }[]).map((villa) => ({
        villa: villa.number,
        ownerName: villa.name,
        extraVehicles: 0,
        vehicles: [] as string[],
        billingFrom: null,
      })),
    );
  },

  async updateVilla(villa, patch) {
    const db = ctx().db;
    const snapshot = await getDocs(query(collection(db, "users"), where("villa", "==", villa)));
    const doc = snapshot.docs[0];
    if (!doc) throw new AppError("not_found", "Villa not found.");
    const data = doc.data();
    await updateDoc(doc.ref, {
      ownerName: patch.ownerName ?? data.ownerName,
      extraVehicles: Math.max(0, Math.min(9, patch.extraVehicles ?? data.extraVehicles ?? 0)),
      vehicles: patch.vehicles ?? data.vehicles ?? [],
    });
    const fresh = await getDoc(doc.ref);
    return {
      villa,
      ownerName: String(fresh.data()?.ownerName ?? ""),
      extraVehicles: Number(fresh.data()?.extraVehicles ?? 0),
      vehicles: (fresh.data()?.vehicles as string[]) ?? [],
    };
  },

  async updateProfile(id, patch) {
    const { auth, db } = ctx();
    if (patch.mobiles.length > MAX_MOBILES) throw new AppError("mobiles", `Up to ${MAX_MOBILES} mobile numbers allowed.`);
    const available = await this.checkEmailAvailable(patch.email);
    const current = auth.currentUser;
    if (!available && current?.email !== patch.email) throw new AppError("email_taken", ERRORS.emailTaken);
    if (current && current.email !== patch.email) {
      try {
        await updateEmail(current, patch.email);
      } catch {
        throw new AppError("recent_login", "Please sign out and back in, then update your email.");
      }
    }
    await updateDoc(doc(db, "users", id), {
      email: patch.email,
      mobiles: patch.mobiles.map((m) => m.replace(/\D/g, "").slice(-10)),
    });
    const snap = await getDoc(doc(db, "users", id));
    return toUser(snap.id, snap.data() as Record<string, unknown>);
  },

  async listPayments() {
    return readAll("payments", toPayment, "paidOn");
  },

  async createPayment(input: PaymentInput) {
    const { db } = ctx();
    const user = await requireCurrentUser();
    const tid = input.tid.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    const duplicate = await getDocs(query(collection(db, "payments"), where("tid", "==", tid), fbLimit(1)));
    if (!duplicate.empty) throw new AppError("duplicate_tid", ERRORS.duplicateTid);
    const payload = {
      ...input,
      tid,
      villa: input.villa || user.villa,
      ownerName: input.ownerName || user.ownerName,
      status: "pending" as const,
      source: input.source ?? ("portal" as const),
      createdAt: new Date().toISOString(),
    };
    const ref = await addDoc(collection(db, "payments"), payload);
    return toPayment(ref.id, payload as unknown as Record<string, unknown>);
  },

  async bulkCreatePayments(inputs) {
    const { db } = ctx();
    const user = await requireCurrentUser();
    let created = 0;
    for (let i = 0; i < inputs.length; i += 400) {
      const chunk = inputs.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const input of chunk) {
        const ref = doc(collection(db, "payments"));
        batch.set(ref, {
          ...input,
          tid: input.tid.replace(/[^a-zA-Z0-9]/g, "").toUpperCase(),
          status: "verified",
          source: input.source ?? "migration",
          createdAt: new Date().toISOString(),
          importedBy: user.id,
        });
        created++;
      }
      await batch.commit();
    }
    return created;
  },

  async updatePayment(id, patch) {
    const { db } = ctx();
    await updateDoc(doc(db, "payments", id), { ...patch });
    const snap = await getDoc(doc(db, "payments", id));
    return toPayment(snap.id, snap.data() as Record<string, unknown>);
  },

  async deletePayment(id) {
    await deleteDoc(doc(ctx().db, "payments", id));
  },

  async listDrives() {
    return readAll("drives", (id, data) => ({ ...(data as unknown as Drive), id }));
  },

  async saveDrive(drive) {
    await setDoc(doc(ctx().db, "drives", drive.id), { ...drive }, { merge: true });
    return drive;
  },

  async deleteDrive(id) {
    await deleteDoc(doc(ctx().db, "drives", id));
  },

  async listReports() {
    return readAll("reports", (id, data) => ({ ...(data as unknown as IssueReport), id }), "createdAt");
  },

  async createReport({ user, category, message, page, snapshot, context }) {
    const { db } = ctx();
    const payload = {
      code: `AR-${Date.now().toString().slice(-4)}`,
      villa: user.villa,
      userId: user.id,
      userName: user.ownerName,
      category,
      message,
      page,
      status: "open" as const,
      snapshotUrl: snapshot ?? null,
      context: context ?? {},
      replies: [],
      createdAt: new Date().toISOString(),
    };
    const ref = await addDoc(collection(db, "reports"), payload);
    return { ...payload, id: ref.id } as IssueReport;
  },

  async replyToReport(id, reply, status) {
    const { db } = ctx();
    const ref = doc(db, "reports", id);
    const snap = await getDoc(ref);
    const existing = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
    const replies = Array.isArray(existing.replies) ? existing.replies : [];
    await updateDoc(ref, { replies: [...replies, reply], ...(status ? { status } : {}) });
    const next = await getDoc(ref);
    return { ...(next.data() as unknown as IssueReport), id: next.id };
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
    const snap = await getDoc(doc(ctx().db, "settings", "society"));
    if (!snap.exists()) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(snap.data() as Partial<SocietySettings>) };
  },

  async saveSettings(patch) {
    const { db } = ctx();
    await setDoc(doc(db, "settings", "society"), { ...patch }, { merge: true });
    return this.getSettings();
  },

  async uploadProof(file, path) {
    const storage = ctx().storage;
    const ref = storageRef(storage, path);
    await uploadBytes(ref, file, { contentType: file.type });
    const url = await getDownloadURL(ref);
    return { url, path };
  },

  async listAudit() {
    return readAll("audit", (id, data) => ({ ...(data as unknown as AuditEntry), id }), "at");
  },

  async logAudit(entry) {
    await addDoc(collection(ctx().db, "audit"), { ...entry, at: new Date().toISOString() });
  },
};
