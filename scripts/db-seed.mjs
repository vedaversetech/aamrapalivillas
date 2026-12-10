#!/usr/bin/env node
/**
 * Seeds the MySQL database with the society data:
 *   51 villas, one login per villa, and the migrated spreadsheet history.
 *
 *   npm run db:seed                     → default password "amrapali@2026"
 *   SEED_PASSWORD="SomethingStrong#1" npm run db:seed
 *
 * Safe to re-run: existing rows are left alone (INSERT IGNORE / ON DUPLICATE KEY).
 */
import mysql from "mysql2/promise";
import { readFile } from "node:fs/promises";
import { randomBytes, randomUUID, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import path from "node:path";
import { loadEnv, poolFromEnv } from "./env.mjs";

loadEnv();
const scrypt = promisify(scryptCallback);
const root = process.cwd();

const villas = JSON.parse(await readFile(path.join(root, "src/data/villas.json"), "utf8"));
const seedPayments = JSON.parse(await readFile(path.join(root, "src/data/seed-payments.json"), "utf8"));
const password = process.env.SEED_PASSWORD ?? "amrapali@2026";
const adminVilla = process.env.SEED_ADMIN_VILLA ?? "25";
const now = new Date().toISOString().slice(0, 19).replace("T", " ");

async function hash(value) {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(value, salt, 64);
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

const pool = poolFromEnv(mysql);
try {
  const [existing] = await pool.query("SELECT COUNT(*) AS total FROM users");
  if (Number(existing[0].total) > 0) {
    console.log(`users table already has ${existing[0].total} rows — villa/login seeding skipped.`);
  } else {
    const hashValue = await hash(password);
    for (const villa of villas) {
      const isAdmin = String(villa.number) === adminVilla;
      const email = isAdmin
        ? process.env.SEED_ADMIN_EMAIL ?? "admin@amrapali.local"
        : `villa${String(villa.number).replace("/", "")}@amrapali.local`;
      await pool.query(
        `INSERT IGNORE INTO users (id, villa, owner_name, email, mobiles, role, active, password_hash, created_at)
         VALUES (?, ?, ?, ?, JSON_ARRAY(), ?, 1, ?, ?)`,
        [randomUUID(), String(villa.number), villa.name, email.toLowerCase(), isAdmin ? "admin" : "owner", hashValue, now],
      );
      // The portal owns these names once seeded — never overwrite an edit from the office.
      await pool.query(
        `INSERT INTO villas (villa, owner_name, extra_vehicles, vehicles) VALUES (?, ?, 0, JSON_ARRAY())
         ON DUPLICATE KEY UPDATE villa = VALUES(villa)`,
        [String(villa.number), villa.name],
      );
    }
    console.log(`✓ ${villas.length} villas + logins (password: ${password})`);
  }

  const [paymentCount] = await pool.query("SELECT COUNT(*) AS total FROM payments");
  if (Number(paymentCount[0].total) > 0) {
    console.log(`payments table already has ${paymentCount[0].total} rows — history import skipped.`);
  } else {
    let inserted = 0;
    for (const row of seedPayments) {
      const [result] = await pool.query(
        `INSERT IGNORE INTO payments (id, villa, owner_name, email, kind, periods, amount, paid_on, mode, tid,
           status, source, created_at)
         VALUES (?, ?, ?, ?, 'maintenance', ?, ?, ?, ?, ?, 'verified', 'migration', ?)`,
        [
          randomUUID(),
          String(row.villa),
          row.name,
          row.email,
          JSON.stringify(row.periods.map(([year, month]) => ({ year, month }))),
          row.amount,
          row.paidOn,
          ["UPI", "IMPS", "NEFT", "RTGS", "Cheque", "Cash"].includes(row.mode) ? row.mode : "UPI",
          String(row.tid),
          `${row.paidOn} 10:00:00`,
        ],
      );
      inserted += result.affectedRows;
    }
    console.log(`✓ ${inserted} historical payments imported`);
  }

  const [settingsRows] = await pool.query("SELECT COUNT(*) AS total FROM settings");
  if (Number(settingsRows[0].total) === 0) {
    const { DEFAULT_SETTINGS } = await import(path.join(root, "src/lib/config.ts"));
    await pool.query("INSERT INTO settings (id, data) VALUES (1, ?)", [JSON.stringify(DEFAULT_SETTINGS)]);
    console.log("✓ default society settings");
  }

  await pool.query("INSERT INTO meta (k, v) VALUES ('revision', '1') ON DUPLICATE KEY UPDATE v = v + 1");
  console.log("\nSeed complete. Sign in with any villa email and the password above.");
} finally {
  await pool.end();
}
