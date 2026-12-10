import type { SocietySettings } from "./types";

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

export const DEFAULT_SETTINGS: SocietySettings = {
  societyName: SOCIETY.name,
  monthlyAmount: 1200,
  upiId: "amrapali.resicom@upi",
  upiName: "Aamrapali Resi-Com",
  dueWindowFrom: 1,
  dueWindowTo: 10,
  reminderEmails: true,
  supportEmail: SOCIETY.supportEmail,
  referencePrefix: "T",
  parkingFee: 500,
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
export const MYSQL_MODE = DATA_MODE === "mysql";

export const DEMO_LOGIN = {
  admin: { email: "admin@amrapali.local", password: "amrapali@2026" },
  owner: { email: "villa17@amrapali.local", password: "amrapali@2026" },
};
