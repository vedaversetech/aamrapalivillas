import { z } from "zod";
import { DEFAULT_RATE_HISTORY, defaultPaymentYears } from "./config";

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email is required")
  .email("Enter a valid email address")
  .transform((value) => value.toLowerCase());

export const mobileSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[^\d]/g, "").slice(-10))
  .refine((value) => /^[6-9]\d{9}$/.test(value), "Enter a valid 10-digit Indian mobile number");

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Password is too long")
  .refine((value) => /[a-zA-Z]/.test(value), "Include at least one letter")
  .refine((value) => /\d/.test(value), "Include at least one number");

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Enter your email or mobile number"),
  password: z.string().min(1, "Enter your password"),
});

export const transactionIdSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase())
  .refine((value) => value.length === 0 || value.length >= 7, "Transaction ID must be at least 7 characters");

export const paymentDraftSchema = z.object({
  periods: z
    .array(z.object({ year: z.number().int().min(2023).max(2100), month: z.number().int().min(1).max(12) }))
    .min(1, "Select at least one month"),
  amount: z.number().positive("Enter a valid amount").max(500000, "Amount looks too high"),
  paidOn: z.string().min(1, "Select the payment date"),
  mode: z.enum(["UPI", "IMPS", "NEFT", "RTGS", "Cheque", "Cash"]),
  tid: z.string().trim().min(7, "Transaction ID must be at least 7 characters"),
  note: z.string().max(280, "Keep the note under 280 characters").optional(),
});

export const driveSchema = z.object({
  title: z.string().trim().min(3, "Give the drive a title").max(80),
  description: z.string().trim().max(400).optional().default(""),
  amount: z.number().min(0).max(100000),
  flexibleAmount: z.boolean(),
  dueDate: z.string().min(1, "Pick a due date"),
  emoji: z.string().max(4).optional().default("🎉"),
});

export const reportSchema = z.object({
  category: z.enum(["bug", "payment", "suggestion", "other"]),
  message: z.string().trim().min(5, "Add one line about the issue").max(500),
});

export const profileSchema = z.object({
  email: emailSchema,
  mobiles: z.array(mobileSchema).max(5, "Up to 5 mobile numbers").default([]),
});

export const settingsSchema = z.object({
  monthlyAmount: z.number().min(100).max(20000),
  upiId: z
    .string()
    .trim()
    .min(3, "Enter the society UPI ID")
    .regex(/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/, "Looks wrong — a UPI ID is like name@bank"),
  upiName: z.string().trim().min(2),
  dueWindowFrom: z.number().int().min(1).max(28),
  dueWindowTo: z.number().int().min(1).max(28),
  supportEmail: emailSchema,
  welcomeMessage: z.string().trim().max(1200, "Keep the greeting under 1200 characters").optional(),
  reminderEmails: z.boolean(),
  referencePrefix: z
    .string()
    .trim()
    .max(4, "Keep the prefix short")
    .regex(/^[A-Za-z]{1,4}$/, "Use 1–4 letters, e.g. T")
    .default("T"),
  parkingFee: z.number().int().min(0, "Parking charge cannot be negative").max(20000).default(500),
  paymentYears: z
    .array(z.number().int().min(2020).max(2100))
    .min(1, "Keep at least one year available")
    .max(12, "Too many years selected")
    .default(defaultPaymentYears()),
  rateHistory: z
    .array(
      z.object({
        from: z.string().regex(/^\d{4}-\d{2}$/, "Use a YYYY-MM month"),
        amount: z.number().int().min(100).max(50000),
      }),
    )
    .min(1, "Keep at least one rate on record")
    .max(40, "Too many rate changes")
    .default(DEFAULT_RATE_HISTORY),
});

export type FieldErrors = Record<string, string>;

export function zodErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const path = issue.path.join(".") || "form";
    if (!out[path]) out[path] = issue.message;
  }
  return out;
}
