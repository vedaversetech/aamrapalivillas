#!/usr/bin/env node
/**
 * Writes database/schema.sql from the TypeScript schema so the file Hostinger's
 * phpMyAdmin needs is always in sync with what the app creates at runtime.
 *
 *   npm run db:schema
 */
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const module_ = await import(path.join(root, "src/lib/server/schema.ts"));
const sql = module_.schemaSqlFile();

await mkdir(path.join(root, "database"), { recursive: true });
await writeFile(path.join(root, "database/schema.sql"), sql, "utf8");
console.log(`database/schema.sql written (${module_.SCHEMA_STATEMENTS.length} statements)`);
