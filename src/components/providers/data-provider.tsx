"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./auth-provider";
import type { PaymentInput } from "@/lib/backend";
import { DEFAULT_SETTINGS, MYSQL_MODE, STAFF_ROLES } from "@/lib/config";
import { currentPeriod, driveProgress, summarize, yearGrid } from "@/lib/domain";
import { rateForMonth } from "@/lib/billing";
import type { AuditEntry, Drive, IssueReport, Payment, Period, SocietySettings, User } from "@/lib/types";

interface DataContextValue {
  loading: boolean;
  /** Bumped whenever the shared data reloads — screens watching live state use it. */
  revision: number;
  payments: Payment[];
  myPayments: Payment[];
  drives: Drive[];
  users: User[];
  /** Database-backed villa list — the office edits these names. */
  villas: { number: string; name: string; extraVehicles: number; billingFrom: string | null }[];
  reports: IssueReport[];
  settings: SocietySettings;
  audit: AuditEntry[];
  isStaff: boolean;
  grid: ReturnType<typeof yearGrid>;
  summary: ReturnType<typeof summarize>;
  pendingQueue: Payment[];
  refresh: () => Promise<void>;
  addPayment: (input: PaymentInput) => Promise<Payment>;
  importPayments: (inputs: PaymentInput[]) => Promise<number>;
  reviewPayment: (id: string, status: "verified" | "rejected", reason?: string) => Promise<void>;
  editPayment: (id: string, patch: Partial<Payment>) => Promise<void>;
  removePayment: (id: string) => Promise<void>;
  saveDrive: (drive: Drive) => Promise<void>;
  removeDrive: (id: string) => Promise<void>;
  submitReport: (input: Omit<Parameters<NonNullable<ReturnType<typeof useAuth>["backend"]>["createReport"]>[0], "user">) => Promise<IssueReport>;
  replyReport: (id: string, message: string, status?: IssueReport["status"]) => Promise<void>;
  updateSettings: (patch: Partial<SocietySettings>) => Promise<void>;
  updateUserRecord: (user: User) => Promise<void>;
  createLogin: (input: {
    villa: string;
    ownerName: string;
    email: string;
    password: string;
    role?: User["role"];
    extraVehicles?: number;
    billingFrom?: string;
  }) => Promise<User>;
  updateVilla: (
    villa: string,
    patch: { ownerName?: string; extraVehicles?: number; vehicles?: string[] },
  ) => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { user, backend } = useAuth();
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [drives, setDrives] = useState<Drive[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [villas, setVillas] = useState<
    { number: string; name: string; extraVehicles: number; billingFrom: string | null }[]
  >([]);
  const [reports, setReports] = useState<IssueReport[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [settings, setSettings] = useState<SocietySettings>(DEFAULT_SETTINGS);

  const isStaff = !!user && STAFF_ROLES.includes(user.role);

  const refresh = useCallback(async () => {
    if (!backend || !user) {
      setPayments([]);
      setDrives([]);
      setUsers([]);
      setVillas([]);
      setReports([]);
      setAudit([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [paymentsData, drivesData, settingsData, reportsData] = await Promise.all([
        backend.listPayments(),
        backend.listDrives(),
        backend.getSettings(),
        backend.listReports(),
      ]);
      setPayments(paymentsData);
      setDrives(drivesData);
      setSettings({ ...DEFAULT_SETTINGS, ...settingsData });
      setReports(
        STAFF_ROLES.includes(user.role)
          ? reportsData
          : reportsData.filter((report) => report.userId === user.id),
      );
      if (STAFF_ROLES.includes(user.role)) {
        const [usersData, auditData, villasData] = await Promise.all([
          backend.listUsers(),
          backend.listAudit(),
          backend.listVillas(),
        ]);
        setUsers(usersData);
        setAudit(auditData);
        setVillas(
          villasData.map((villa) => ({
            number: villa.villa,
            name: villa.ownerName,
            extraVehicles: villa.extraVehicles,
            billingFrom: villa.billingFrom,
          })),
        );
      } else {
        setUsers([]);
        setAudit([]);
        setVillas([]);
      }
    } finally {
      setLoading(false);
      setRevision((value) => value + 1);
    }
  }, [backend, user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /**
   * Live updates: every mutation on the server bumps a revision counter. This
   * long-poll watches it and re-fetches, so a payment verified by the office
   * appears on the owner's phone within a second — no refresh needed.
   */
  useEffect(() => {
    if (!MYSQL_MODE || !user) return;
    let cancelled = false;
    let since = 0;

    const loop = async () => {
      while (!cancelled) {
        try {
          const response = await fetch(`/api/live?since=${since}`, { cache: "no-store", credentials: "same-origin" });
          if (cancelled) return;
          if (!response.ok) {
            await new Promise((resolve) => setTimeout(resolve, 5000));
            continue;
          }
          const json = (await response.json()) as { revision?: number };
          const revision = Number(json.revision ?? 0);
          if (revision > since) {
            const first = since === 0;
            since = revision;
            if (!first) await refresh();
          }
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 5000));
        }
      }
    };

    void loop();
    return () => {
      cancelled = true;
    };
  }, [user, refresh]);

  const myPayments = useMemo(() => {
    if (!user) return [];
    return payments
      .filter((payment) => payment.villa === user.villa)
      .sort((a, b) => b.paidOn.localeCompare(a.paidOn));
  }, [payments, user]);

  const rateFor = useCallback((period: Period) => rateForMonth(settings, period), [settings]);

  const grid = useMemo(() => {
    const period = currentPeriod();
    return yearGrid(myPayments, period.year, {
      monthlyAmount: settings.monthlyAmount,
      current: period,
      rateFor,
    });
  }, [myPayments, settings.monthlyAmount, rateFor]);

  const summary = useMemo(
    () => summarize(myPayments, { monthlyAmount: settings.monthlyAmount, rateFor }),
    [myPayments, settings.monthlyAmount, rateFor],
  );

  const pendingQueue = useMemo(
    () =>
      payments
        .filter((p) => p.status === "pending")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [payments],
  );

  const logAudit = useCallback(
    async (action: string, target: string, meta?: string) => {
      if (!backend || !user) return;
      // With MySQL the server writes the audit row inside the same transaction
      // as the change, so the client must not duplicate it.
      if (MYSQL_MODE) return;
      await backend.logAudit({ actorId: user.id, actorName: user.ownerName, action, target, meta });
      setAudit((prev) => [
        { id: `${Date.now()}`, at: new Date().toISOString(), actorId: user.id, actorName: user.ownerName, action, target, meta },
        ...prev,
      ]);
    },
    [backend, user],
  );

  const addPayment = useCallback(
    async (input: PaymentInput) => {
      if (!backend) throw new Error("Not ready");
      const payment = await backend.createPayment(input);
      setPayments((prev) => [payment, ...prev]);
      await logAudit("payment.created", `${payment.villa} · ${payment.tid}`, `₹${payment.amount}`);
      return payment;
    },
    [backend, logAudit],
  );

  const importPayments = useCallback(
    async (inputs: PaymentInput[]) => {
      if (!backend) return 0;
      const count = await backend.bulkCreatePayments(inputs);
      await refresh();
      await logAudit("payments.imported", `${count} records`, "migration");
      return count;
    },
    [backend, refresh, logAudit],
  );

  const reviewPayment = useCallback(
    async (id: string, status: "verified" | "rejected", reason?: string) => {
      if (!backend || !user) return;
      const patch: Partial<Payment> = {
        status,
        reviewedBy: user.ownerName,
        reviewedAt: new Date().toISOString(),
        rejectReason: status === "rejected" ? reason : undefined,
      };
      const updated = await backend.updatePayment(id, patch);
      setPayments((prev) => prev.map((p) => (p.id === id ? updated : p)));
      await logAudit(`payment.${status}`, updated.villa, reason);
    },
    [backend, user, logAudit],
  );

  const editPayment = useCallback(
    async (id: string, patch: Partial<Payment>) => {
      if (!backend) return;
      const updated = await backend.updatePayment(id, patch);
      setPayments((prev) => prev.map((p) => (p.id === id ? updated : p)));
      await logAudit("payment.edited", updated.villa, Object.keys(patch).join(", "));
    },
    [backend, logAudit],
  );

  const removePayment = useCallback(
    async (id: string) => {
      if (!backend) return;
      const target = payments.find((p) => p.id === id);
      await backend.deletePayment(id);
      setPayments((prev) => prev.filter((p) => p.id !== id));
      await logAudit("payment.deleted", target?.villa ?? id);
    },
    [backend, payments, logAudit],
  );

  const saveDrive = useCallback(
    async (drive: Drive) => {
      if (!backend) return;
      const saved = await backend.saveDrive(drive);
      setDrives((prev) => {
        const exists = prev.some((d) => d.id === saved.id);
        return exists ? prev.map((d) => (d.id === saved.id ? saved : d)) : [saved, ...prev];
      });
      await logAudit("drive.saved", saved.title, `₹${saved.amount}`);
    },
    [backend, logAudit],
  );

  const removeDrive = useCallback(
    async (id: string) => {
      if (!backend) return;
      await backend.deleteDrive(id);
      setDrives((prev) => prev.filter((d) => d.id !== id));
      await logAudit("drive.deleted", id);
    },
    [backend, logAudit],
  );

  const submitReport = useCallback<DataContextValue["submitReport"]>(
    async (input) => {
      if (!backend || !user) throw new Error("Not ready");
      const report = await backend.createReport({ ...input, user });
      setReports((prev) => [report, ...prev]);
      await logAudit("report.created", report.code, input.category);
      return report;
    },
    [backend, user, logAudit],
  );

  const replyReport = useCallback(
    async (id: string, message: string, status?: IssueReport["status"]) => {
      if (!backend || !user) return;
      const reply = {
        id: `r_${Date.now()}`,
        authorId: user.id,
        authorName: user.ownerName,
        authorRole: user.role,
        message,
        at: new Date().toISOString(),
      };
      const updated = await backend.replyToReport(id, reply, status);
      setReports((prev) => prev.map((r) => (r.id === id ? { ...r, ...updated } : r)));
    },
    [backend, user],
  );

  const updateSettings = useCallback(
    async (patch: Partial<SocietySettings>) => {
      if (!backend) return;
      const next = await backend.saveSettings(patch);
      setSettings(next);
      await logAudit("settings.updated", "society", Object.keys(patch).join(", "));
    },
    [backend, logAudit],
  );

  const updateVilla = useCallback(
    async (villa: string, patch: { ownerName?: string; extraVehicles?: number; vehicles?: string[] }) => {
      if (!backend) return;
      const saved = await backend.updateVilla(villa, patch);
      setVillas((prev) =>
        prev.map((row) => (row.number === villa ? { ...row, name: saved.ownerName, extraVehicles: saved.extraVehicles } : row)),
      );
      setUsers((prev) =>
        prev.map((u) =>
          u.villa === villa
            ? { ...u, ownerName: saved.ownerName, extraVehicles: saved.extraVehicles, vehicles: saved.vehicles }
            : u,
        ),
      );
      await refresh();
      await logAudit(
        "villa.updated",
        villa,
        patch.extraVehicles !== undefined ? `extra four-wheelers: ${saved.extraVehicles}` : undefined,
      );
    },
    [backend, refresh, logAudit],
  );

  const createLogin = useCallback(
    async (input: {
      villa: string;
      ownerName: string;
      email: string;
      password: string;
      role?: User["role"];
      extraVehicles?: number;
      billingFrom?: string;
    }) => {
      if (!backend) throw new Error("The database is not ready yet.");
      const created = await backend.createVillaLogin(input);
      setUsers((prev) => [...prev, created]);
      setVillas((prev) =>
        prev.some((row) => row.number === created.villa)
          ? prev.map((row) => (row.number === created.villa ? { ...row, name: created.ownerName } : row))
          : [
              ...prev,
              {
                number: created.villa,
                name: created.ownerName,
                extraVehicles: created.extraVehicles ?? 0,
                billingFrom: input.billingFrom ?? null,
              },
            ],
      );
      await refresh();
      await logAudit("user.created", created.villa, created.email);
      return created;
    },
    [backend, refresh, logAudit],
  );

  const updateUserRecord = useCallback(
    async (record: User) => {
      if (!backend) return;
      const saved = await backend.saveUser(record);
      setUsers((prev) => prev.map((u) => (u.id === saved.id ? saved : u)));
      setVillas((prev) =>
        prev.map((villa) => (villa.number === saved.villa ? { ...villa, name: saved.ownerName } : villa)),
      );
      await logAudit("user.updated", record.villa, `role: ${record.role}`);
    },
    [backend, logAudit],
  );

  const value: DataContextValue = {
    loading,
    revision,
    payments,
    myPayments,
    drives,
    users,
    villas,
    reports,
    settings,
    audit,
    isStaff,
    grid,
    summary,
    pendingQueue,
    refresh,
    addPayment,
    importPayments,
    reviewPayment,
    editPayment,
    removePayment,
    saveDrive,
    removeDrive,
    submitReport,
    replyReport,
    updateSettings,
    updateUserRecord,
    createLogin,
    updateVilla,
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside DataProvider");
  return ctx;
}

export { driveProgress };
