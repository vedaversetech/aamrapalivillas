#!/usr/bin/env node
/**
 * Deploy sanity check. Run it on the server (or locally against the production
 * database) before and after going live:  npm run preflight
 *
 * It never changes data — it only reads.
 */
import mysql from "mysql2/promise";
import { access, mkdir } from "node:fs/promises";
import path from "node:path";
import { loadEnv, poolFromEnv } from "./env.mjs";

loadEnv();

const REQUIRED_TABLES = [
  "villas", "users", "sessions", "login_events", "device_blocks", "password_resets",
  "payments", "drives", "reports", "settings", "audit", "meta", "gateway_config",
];

const ok = (label, detail = "") => console.log(`  ✓ ${label}${detail ? ` — ${detail}` : ""}`);
const warn = (label, detail = "") => console.log(`  ! ${label}${detail ? ` — ${detail}` : ""}`);
const bad = (label, detail = "") => console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);

console.log("\nAamrapali portal — preflight\n");

// ---------------------------------------------------------------- environment
console.log("Environment");
const mode = process.env.NEXT_PUBLIC_DATA_MODE ?? "demo";
mode === "mysql" ? ok("data mode", "mysql") : bad("data mode", `${mode} (expected mysql)`);

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";
appUrl.startsWith("https://")
  ? ok("public URL", appUrl)
  : warn("public URL", appUrl || "missing — receipts and emails will show localhost");

process.env.APP_SECRET ? ok("APP_SECRET set") : warn("APP_SECRET missing", "gateway secrets fall back to MYSQL_PASSWORD");
process.env.CRON_SECRET ? ok("CRON_SECRET set") : warn("CRON_SECRET missing", "the reminder endpoint is public");
process.env.RESEND_API_KEY ? ok("Resend key set") : warn("Resend key missing", "emails are logged, not sent");

// -------------------------------------------------------------------- database
console.log("\nDatabase");
let pool;
try {
  pool = poolFromEnv(mysql);
  const [version] = await pool.query("SELECT VERSION() AS v");
  ok("connected", `MySQL ${version[0].v}`);
} catch (error) {
  bad("cannot connect", error instanceof Error ? error.message : String(error));
  process.exit(1);
}

try {
  const [tables] = await pool.query("SHOW TABLES");
  const present = new Set(tables.map((row) => Object.values(row)[0]));
  const missing = REQUIRED_TABLES.filter((name) => !present.has(name));
  missing.length ? bad("tables missing", missing.join(", ")) : ok("all tables present", `${REQUIRED_TABLES.length}`);

  const count = async (sql) => Number((await pool.query(sql))[0][0].n);
  const [villas, users, payments, due] = await Promise.all([
    count("SELECT COUNT(*) AS n FROM villas"),
    count("SELECT COUNT(*) AS n FROM users"),
    count("SELECT COUNT(*) AS n FROM payments"),
    count("SELECT COUNT(*) AS n FROM payments WHERE status = 'pending'"),
  ]);
  villas ? ok("villas", String(villas)) : bad("villas", "empty — run npm run db:seed");
  users ? ok("logins", String(users)) : bad("logins", "empty — run npm run db:seed");
  payments ? ok("payments", `${payments} (${due} awaiting review)`) : warn("payments", "no history imported yet");

  const [adminRows] = await pool.query("SELECT email FROM users WHERE role = 'admin' LIMIT 1");
  adminRows.length ? ok("admin login", adminRows[0].email) : warn("admin login", "no admin account");

  const [settingsRows] = await pool.query("SELECT data FROM settings WHERE id = 1");
  if (settingsRows.length) {
    const data = typeof settingsRows[0].data === "string" ? JSON.parse(settingsRows[0].data) : settingsRows[0].data;
    ok("maintenance rate", `₹${data.monthlyAmount} · years ${(data.paymentYears ?? []).join(", ")}`);
  } else {
    warn("settings row missing", "the app will create it on the first request");
  }

  const [gatewayRows] = await pool.query(
    "SELECT enabled, key_id, webhook_secret IS NOT NULL AS hook FROM gateway_config WHERE id = 1",
  );
  if (!gatewayRows.length) {
    warn("Razorpay", "not configured yet — add keys in Society office → Payment gateway");
  } else {
    const row = gatewayRows[0];
    const kind = String(row.key_id).startsWith("rzp_test_") ? "test" : "live";
    row.enabled
      ? ok("Razorpay", `${kind} mode · online payments ON${row.hook ? " · webhook secret saved" : ""}`)
      : warn("Razorpay", `${kind} mode, switched off`);
  }
} finally {
  await pool.end();
}

// --------------------------------------------------------------------- uploads
console.log("\nFiles");
const uploads = path.join(process.cwd(), "public", "uploads");
try {
  await mkdir(uploads, { recursive: true });
  await access(uploads);
  ok("uploads folder writable", uploads.replace(process.cwd(), "."));
} catch (error) {
  bad("uploads folder not writable", error instanceof Error ? error.message : String(error));
}

console.log("\nDone. Anything marked ✗ must be fixed before owners sign in.\n");
