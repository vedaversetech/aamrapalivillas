#!/usr/bin/env node
/** Creates every table (idempotent) and the default settings row.  npm run db:init */
import mysql from "mysql2/promise";
import path from "node:path";
import { loadEnv, poolFromEnv } from "./env.mjs";

loadEnv();
const root = process.cwd();
const { SCHEMA_STATEMENTS } = await import(path.join(root, "src/lib/server/schema.ts"));
const { DEFAULT_SETTINGS } = await import(path.join(root, "src/lib/config.ts"));

const pool = poolFromEnv(mysql);
try {
  for (const statement of SCHEMA_STATEMENTS) {
    await pool.query(statement);
    const label = statement.trim().split(/\s+/).slice(0, 6).join(" ");
    console.log(`✓ ${label}`);
  }
  await pool.query("INSERT IGNORE INTO settings (id, data) VALUES (1, ?)", [JSON.stringify(DEFAULT_SETTINGS)]);
  console.log("✓ default society settings");
  console.log("\nDatabase ready.");
} finally {
  await pool.end();
}
