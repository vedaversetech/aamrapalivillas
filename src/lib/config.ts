import type { RateEntry, SocietySettings } from "./types";

export const SOCIETY = {
  /** Registered society name — shown on the login page, receipts and emails. */
  legalName: "Aamrapali Resi-Com Villa Owners Co Op Housing Services Society Ltd.",
  /** Everyday name used in navigation and headings. */
  name: "Aamrapali Resi-Com",
  shortName: "Aamrapali",
  tagline: "Pay · Record · Track",
  established: 2023,
  /** Production site (set NEXT_PUBLIC_APP_URL to override in other environments). */
  url: process.env.NEXT_PUBLIC_APP_URL || "https://aamrapalivillas.org.in",
  domain: "aamrapalivillas.org.in",
  /** Single contact point for account requests, receipts and reminders. */
  supportEmail: "aamrapalivilla@gmail.com",
};

/** First year the society billed maintenance. */
export const LEDGER_START_YEAR = 2024;

/**
 * Years a villa can pay for out of the box: everything since the ledger began,
 * plus the coming year so next year's payments are already possible.
 */
export function defaultPaymentYears(today = new Date()) {
  const last = today.getFullYear() + 1;
  return Array.from({ length: Math.max(1, last - LEDGER_START_YEAR + 1) }, (_, i) => LEDGER_START_YEAR + i);
}

/** The rates the society actually charged, newest last. */
export const DEFAULT_RATE_HISTORY: RateEntry[] = [
  { from: "2024-07", amount: 1000 },
  { from: "2025-01", amount: 1200 },
];

export const DEFAULT_SETTINGS: SocietySettings = {
  societyName: SOCIETY.name,
  monthlyAmount: 1200,
  upiId: "amrapali.resicom@upi",
  upiName: "Aamrapali Resi-Com",
  dueWindowFrom: 1,
  dueWindowTo: 10,
  reminderEmails: true,
  supportEmail: SOCIETY.supportEmail,
  welcomeMessage: [
    "Namaste {owner} 🙏",
    "",
    "Your portal login for Villa {villa} at {society} is ready.",
    "",
    "Login: {url}/login",
    "Email: {email}",
    "Password: {password}",
    "",
    "Please change the password after your first sign-in (Profile → Change password).",
  ].join("\n"),
  referencePrefix: "T",
  parkingFee: 500,
  paymentYears: defaultPaymentYears(),
  rateHistory: DEFAULT_RATE_HISTORY,
};

/** Every villa may park one four-wheeler free; extra ones are billed monthly. */
export const INCLUDED_VEHICLES = 1;
export const MAX_EXTRA_VEHICLES = 4;

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export const PAYMENT_MODES = ["UPI", "IMPS", "NEFT", "RTGS", "Cheque", "Cash"] as const;

export const ROLE_LABELS: Record<string, string> = {
  owner: "Villa Owner",
  coordinator: "Society Co-ordinator",
  manager: "Manager",
  admin: "Admin",
};

/** Roles allowed to open the admin console. */
export const STAFF_ROLES: string[] = ["admin", "manager", "coordinator"];

/** How many mobile numbers one account can hold (login works with any of them). */
export const MAX_MOBILES = 5;

export type DataMode = "demo" | "firebase" | "mysql";

const requestedMode = (process.env.NEXT_PUBLIC_DATA_MODE ?? "demo").toLowerCase();

/** "demo" seeds your real history in the browser; "mysql" is the live Hostinger DB. */
export const DATA_MODE: DataMode =
  requestedMode === "mysql" || requestedMode === "firebase" ? (requestedMode as DataMode) : "demo";

export const DEMO_MODE = DATA_MODE === "demo";

/**
 * True on hosts without a writable disk (Vercel). The UI then skips the
 * screenshot step instead of offering an upload that cannot work.
 */
export const UPLOADS_DISABLED =
  process.env.NEXT_PUBLIC_UPLOADS_DISABLED === "true" || Boolean(process.env.NEXT_PUBLIC_VERCEL_ENV);
export const MYSQL_MODE = DATA_MODE === "mysql";

export const DEMO_LOGIN = {
  admin: { email: "admin@amrapali.local", password: "amrapali@2026" },
  owner: { email: "villa17@amrapali.local", password: "amrapali@2026" },
};
