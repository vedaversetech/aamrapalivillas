#!/usr/bin/env node
/**
 * Replaces the seeded placeholder logins (villa12@amrapali.local) with the real
 * owner addresses found in the migrated payment history.
 *
 *   npm run db:emails            → preview only, changes nothing
 *   npm run db:emails -- --apply → writes the addresses
 *
 * Rules:
 *   • the most recent payment row for a villa wins
 *   • an address used by two villas goes to the one that paid most recently,
 *     the other villa keeps its placeholder so no login is ever lost
 *   • anything that is not a valid address is ignored
 *   • the admin account keeps its own address — it is the society's contact
 */
import mysql from "mysql2/promise";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadEnv, poolFromEnv } from "./env.mjs";

loadEnv();
const apply = process.argv.includes("--apply");
const root = process.cwd();

const payments = JSON.parse(await readFile(path.join(root, "src/data/seed-payments.json"), "utf8"));

/** villa → { email, paidOn } keeping the newest payment row. */
const latest = new Map();
for (const row of payments) {
  const villa = String(row.villa ?? "");
  const email = String(row.email ?? "").trim().toLowerCase();
  if (!villa || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) continue;
  const seen = latest.get(villa);
  if (!seen || String(row.paidOn) > seen.paidOn) latest.set(villa, { email, paidOn: String(row.paidOn) });
}

/** One address may only own one login — keep the most recent payer. */
const owner = new Map();
const skipped = [];
for (const [villa, entry] of [...latest.entries()].sort((a, b) => b[1].paidOn.localeCompare(a[1].paidOn))) {
  const taken = [...owner.entries()].find(([, o]) => o.email === entry.email);
  if (taken) {
    skipped.push({ villa, email: entry.email, because: `already used by villa ${taken[0]}` });
    continue;
  }
  owner.set(villa, entry);
}

const pool = poolFromEnv(mysql);
try {
  const [users] = await pool.query("SELECT villa, email, role FROM users ORDER BY villa + 0, villa");
  const known = new Map(users.map((u) => [String(u.villa), String(u.email)]));
  const admins = new Set(users.filter((u) => u.role === "admin").map((u) => String(u.villa)));

  const changes = [];
  for (const [villa, entry] of owner) {
    const current = known.get(villa);
    if (admins.has(villa)) {
      skipped.push({ villa, email: entry.email, because: "admin account keeps its address" });
      continue;
    }
    if (!current) {
      skipped.push({ villa, email: entry.email, because: "no account for this villa" });
      continue;
    }
    if (current.toLowerCase() === entry.email) continue;
    changes.push({ villa, from: current, to: entry.email, paidOn: entry.paidOn });
  }

  console.log(`${apply ? "APPLYING" : "PREVIEW"} — ${changes.length} login(s) would change, ${skipped.length} skipped\n`);
  for (const c of changes) console.log(`  villa ${c.villa.padEnd(5)} ${c.from} → ${c.to}`);
  if (skipped.length) {
    console.log("\nskipped:");
    for (const s of skipped) console.log(`  villa ${String(s.villa).padEnd(5)} ${s.email} — ${s.because}`);
  }

  if (!apply) {
    console.log("\nNothing written. Re-run with `npm run db:emails -- --apply` to save these addresses.");
  } else {
    for (const c of changes) {
      await pool.query("UPDATE users SET email = ? WHERE villa = ?", [c.to, c.villa]);
    }
    console.log(`\nDone — ${changes.length} login(s) updated. Owners sign in with those email addresses now.`);
  }
} finally {
  await pool.end();
}
