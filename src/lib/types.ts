export type Role = "owner" | "coordinator" | "manager" | "admin";

export type PaymentStatus = "pending" | "verified" | "rejected";

export type PaymentMode = "UPI" | "IMPS" | "NEFT" | "RTGS" | "Cheque" | "Cash";

export type PaymentSource = "portal" | "migration" | "admin" | "gateway";

export type PaymentKind = "maintenance" | "drive";

export interface Period {
  year: number;
  month: number; // 1-12
}

export interface User {
  id: string;
  villa: string;
  ownerName: string;
  email: string;
  mobiles: string[];
  role: Role;
  active: boolean;
  /** Extra four-wheelers parked beyond the one the society allows free. */
  extraVehicles?: number;
  /** Optional registration numbers for the extra vehicles. */
  vehicles?: string[];
  createdAt: string;
  lastLoginAt?: string;
  /** demo-mode only; never used with real Firebase auth */
  passwordHash?: string;
}

export interface Payment {
  id: string;
  villa: string;
  ownerName: string;
  email: string;
  kind: PaymentKind;
  driveId?: string;
  periods: Period[];
  amount: number;
  paidOn: string;
  mode: PaymentMode;
  tid: string;
  proofUrl?: string;
  proofPath?: string;
  status: PaymentStatus;
  note?: string;
  rejectReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  source: PaymentSource;
  /** Server-side signature printed in the receipt QR (present in mysql mode). */
  verifyCode?: string;
  createdAt: string;
}

export interface Drive {
  id: string;
  title: string;
  description: string;
  kind: "festival" | "special";
  amount: number;
  flexibleAmount: boolean;
  dueDate: string;
  emoji: string;
  active: boolean;
  createdBy: string;
  createdAt: string;
}

export type ReportStatus = "open" | "in_progress" | "resolved";

export interface ReportReply {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: Role;
  message: string;
  at: string;
}

export interface IssueReport {
  id: string;
  code: string;
  villa: string;
  userId: string;
  userName: string;
  category: "bug" | "payment" | "suggestion" | "other";
  message: string;
  page: string;
  status: ReportStatus;
  snapshotUrl?: string;
  context?: {
    userAgent?: string;
    viewport?: string;
    theme?: string;
    errors?: string[];
  };
  replies: ReportReply[];
  createdAt: string;
}

/** One signed-in device. Owners can review and revoke these at any time. */
export interface ActiveSession {
  id: string;
  device: string;
  browser: string;
  os: string;
  ip: string;
  userAgent: string;
  city: string;
  region: string;
  country: string;
  lat: number | null;
  lon: number | null;
  createdAt: string;
  lastSeenAt?: string;
  expiresAt: string;
  /** True for the session making the current request. */
  current: boolean;
}

export type LoginOutcome = "success" | "blocked" | "failed";

export interface LoginEvent {
  id: string;
  at: string;
  outcome: LoginOutcome;
  device: string;
  browser: string;
  os: string;
  ip: string;
  city: string;
  region: string;
  country: string;
  lat: number | null;
  lon: number | null;
}

export interface DeviceBlock {
  id: string;
  label: string;
  device: string;
  browser: string;
  os: string;
  blockedBy: string;
  createdAt: string;
}

export interface SessionOverview {
  sessions: ActiveSession[];
  history: LoginEvent[];
  blocks: DeviceBlock[];
  currentId: string | null;
}

/** Admin view: every active session across the society. */
export interface ActiveSessionAdmin extends ActiveSession {
  userId: string;
  villa: string;
  ownerName: string;
  email: string;
  role: Role;
}

/** What the admin panel is allowed to know about the Razorpay connection. */
export interface GatewayStatus {
  provider: "razorpay";
  configured: boolean;
  enabled: boolean;
  testMode: boolean;
  source: "database" | "environment" | "none";
  keyIdMasked: string;
  webhookConfigured: boolean;
  verifiedAt?: string;
  verifiedBy?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  action: string;
  target: string;
  meta?: string;
}

/** A monthly maintenance rate that applies from a given month onwards. */
export interface RateEntry {
  /** "YYYY-MM" — first month this rate applies to. */
  from: string;
  amount: number;
}

export interface SocietySettings {
  societyName: string;
  monthlyAmount: number;
  upiId: string;
  upiName: string;
  dueWindowFrom: number;
  dueWindowTo: number;
  reminderEmails: boolean;
  supportEmail: string;
  /**
   * Greeting sent to an owner together with their login details. Placeholders:
   * {owner} {villa} {email} {password} {url} {society}. May be left empty.
   */
  welcomeMessage: string;
  /** Leading letter of the payment reference — "T" for Triplex villas. */
  referencePrefix: string;
  /** Monthly charge for every four-wheeler parked beyond the first one. */
  parkingFee: number;
  /**
   * Years owners may currently pay for. Admins control this list, but a year
   * that already has payments on record can never be removed.
   */
  paymentYears: number[];
  /**
   * Effective-dated maintenance rates. A month is always billed at the rate that
   * was in force in that month, so raising the amount today never re-prices
   * older unpaid months.
   */
  rateHistory: RateEntry[];
}
