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
};

export const DEFAULT_SETTINGS: SocietySettings = {
  societyName: SOCIETY.name,
  monthlyAmount: 1200,
  upiId: "amrapali.resicom@upi",
  upiName: "Aamrapali Resi-Com",
  dueWindowFrom: 1,
  dueWindowTo: 10,
  reminderEmails: true,
  supportEmail: "pshreyash50@gmail.com",
  referencePrefix: "T",
};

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

export const DEMO_MODE = process.env.NEXT_PUBLIC_DATA_MODE !== "firebase";

export const DEMO_LOGIN = {
  admin: { email: "admin@amrapali.local", password: "amrapali@2026" },
  owner: { email: "villa17@amrapali.local", password: "amrapali@2026" },
};
