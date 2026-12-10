import type {
  ActiveSessionAdmin,
  AuditEntry,
  Drive,
  GatewayStatus,
  IssueReport,
  Payment,
  Role,
  SessionOverview,
  SocietySettings,
  User,
} from "./types";

export interface PaymentInput {
  villa: string;
  ownerName: string;
  email: string;
  kind: "maintenance" | "drive";
  driveId?: string;
  periods: { year: number; month: number }[];
  amount: number;
  paidOn: string;
  mode: Payment["mode"];
  tid: string;
  note?: string;
  proofUrl?: string;
  proofPath?: string;
  source?: Payment["source"];
}

export interface Backend {
  mode: "demo" | "firebase" | "mysql";

  signIn(identifier: string, password: string): Promise<User>;
  signOut(): Promise<void>;
  restore(): Promise<User | null>;
  requestPasswordReset(email: string): Promise<void>;
  resetPassword(token: string, password: string): Promise<void>;
  changePassword(current: string, next: string): Promise<void>;
  checkEmailAvailable(email: string): Promise<boolean>;

  listUsers(): Promise<User[]>;
  getUser(id: string): Promise<User | null>;
  findUserByIdentifier(identifier: string): Promise<User | null>;
  saveUser(user: User): Promise<User>;
  updateProfile(id: string, patch: Pick<User, "email" | "mobiles">): Promise<User>;
  /** Admin only: sets a password on behalf of an owner (also ends their sessions). */
  setUserPassword(id: string, password: string): Promise<boolean>;
  /** Admin only: creates a portal login for a villa that does not have one yet. */
  createVillaLogin(input: {
    villa: string;
    ownerName: string;
    email: string;
    password: string;
    role?: Role;
    extraVehicles?: number;
    /** YYYY-MM the villa starts being billed (omit for the society ledger start). */
    billingFrom?: string;
  }): Promise<User>;
  /** Live villa list with the names the office maintains (not the seed file). */
  listVillas(): Promise<
    { villa: string; ownerName: string; extraVehicles: number; vehicles: string[]; billingFrom: string | null }[]
  >;
  /** Parking: how many extra four-wheelers this villa keeps (0 = only the free one). */
  updateVilla(villa: string, patch: { ownerName?: string; extraVehicles?: number; vehicles?: string[] }): Promise<{
    villa: string;
    ownerName: string;
    extraVehicles: number;
    vehicles: string[];
  }>;

  listPayments(): Promise<Payment[]>;
  createPayment(input: PaymentInput): Promise<Payment>;
  bulkCreatePayments(inputs: PaymentInput[]): Promise<number>;
  updatePayment(id: string, patch: Partial<Payment>): Promise<Payment>;
  deletePayment(id: string): Promise<void>;

  listDrives(): Promise<Drive[]>;
  saveDrive(drive: Drive): Promise<Drive>;
  deleteDrive(id: string): Promise<void>;

  listReports(): Promise<IssueReport[]>;
  createReport(input: {
    user: User;
    category: IssueReport["category"];
    message: string;
    page: string;
    snapshot: string | null;
    context: IssueReport["context"];
  }): Promise<IssueReport>;
  replyToReport(id: string, reply: IssueReport["replies"][number], status?: IssueReport["status"]): Promise<IssueReport>;

  /** Razorpay connection, as the office sees it (masked, no secrets). */
  getGateway(): Promise<GatewayStatus>;
  saveGateway(patch: {
    keyId?: string;
    keySecret?: string;
    webhookSecret?: string;
    enabled?: boolean;
  }): Promise<GatewayStatus>;
  testGateway(): Promise<GatewayStatus>;
  clearGateway(): Promise<GatewayStatus>;

  /** Every device signed in to this account, plus its recent sign-in trail. */
  listSessions(): Promise<SessionOverview>;
  /** Signs one device out. `userId` is only used by staff managing someone else. */
  revokeSession(id: string, userId?: string): Promise<{ current: boolean }>;
  /** Signs out every device except the one making the request. */
  revokeOtherSessions(): Promise<number>;
  /** Signs the device out and refuses it at the next sign-in until unblocked. */
  blockSession(id: string, userId?: string): Promise<boolean>;
  unblockDevice(id: string, userId?: string): Promise<boolean>;
  /** Staff view: all active sessions across the society. */
  listAllSessions(): Promise<ActiveSessionAdmin[]>;

  getSettings(): Promise<SocietySettings>;
  saveSettings(patch: Partial<SocietySettings>): Promise<SocietySettings>;

  uploadProof(file: File, path: string): Promise<{ url: string; path: string }>;

  listAudit(): Promise<AuditEntry[]>;
  logAudit(entry: Omit<AuditEntry, "id" | "at">): Promise<void>;

  resetDemoData?(): Promise<void>;
}

export class AppError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "AppError";
  }
}

export const ERRORS = {
  invalidCredentials: "Email/mobile or password is incorrect.",
  inactive: "This account has been deactivated. Please contact the society office.",
  duplicateTid: "This transaction ID has already been recorded. Please check your receipt.",
  duplicatePeriod: "A payment for one of the selected months is already on record.",
  notFound: "We could not find an account with those details.",
  emailTaken: "This email is already linked to another villa account.",
} as const;

export function roleRank(role: Role) {
  return { owner: 0, coordinator: 1, manager: 2, admin: 3 }[role];
}

export function canManage(role: Role, minimum: Role = "coordinator") {
  return roleRank(role) >= roleRank(minimum);
}
