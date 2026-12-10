#!/usr/bin/env node
/**
 * Creates every table (idempotent) and the default settings row.  npm run db:init
 *
 * It executes `database/schema.sql` — the same file you import in phpMyAdmin —
 * instead of importing TypeScript, so it runs on any Node 18+ host.
 * Regenerate that file with `npm run db:schema` after changing schema.ts.
 */
import mysql from "mysql2/promise";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadEnv, poolFromEnv } from "./env.mjs";

loadEnv();
const root = process.cwd();
const sql = await readFile(path.join(root, "database", "schema.sql"), "utf8");

/** The generated file holds one statement per line group, each ended by ";" on its own line-ish. */
const statements = sql
  .split(/;\s*\n/)
  .map((part) =>
    part
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n")
      .trim(),
  )
  .filter(Boolean);

const pool = poolFromEnv(mysql);
try {
  for (const statement of statements) {
    await pool.query(statement);
    const label = statement.replace(/\s+/g, " ").trim().split(" ").slice(0, 6).join(" ");
    console.log(`✓ ${label}…`);
  }

  // Default society settings: only needed before the app serves its first request.
  try {
    const { DEFAULT_SETTINGS } = await import(path.join(root, "src/lib/config.ts"));
    await pool.query("INSERT IGNORE INTO settings (id, data) VALUES (1, ?)", [JSON.stringify(DEFAULT_SETTINGS)]);
    console.log("✓ default society settings");
  } catch {
    console.log("• default settings are written by the app on its first request");
  }

  console.log(`\nDatabase ready — ${statements.length} statements applied.`);
} finally {
  await pool.end();
}
