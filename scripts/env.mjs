import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

/** Minimal .env loader so the scripts work outside Next.js. */
export function loadEnv() {
  for (const file of [".env.local", ".env", ".env.production"]) {
    const full = path.join(process.cwd(), file);
    if (!existsSync(full)) continue;
    for (const line of readFileSync(full, "utf8").split("\n")) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
      if (!match) continue;
      const key = match[1];
      if (process.env[key] !== undefined) continue;
      let value = match[2].trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      process.env[key] = value.replace(/\\n/g, "\n");
    }
  }
}

export function poolFromEnv(mysql) {
  const required = ["MYSQL_HOST", "MYSQL_DATABASE"];
  const missing = required.filter((key) => !process.env[key]);
  if (!process.env.MYSQL_USER && !process.env.MYSQL_USERNAME) missing.push("MYSQL_USER");
  if (missing.length) {
    console.error(`Missing environment variables: ${missing.join(", ")}`);
    console.error("Copy .env.example to .env.local and fill in the Hostinger MySQL details.");
    process.exit(1);
  }
  return mysql.createPool({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT ?? 3306),
    user: process.env.MYSQL_USER ?? process.env.MYSQL_USERNAME,
    password: process.env.MYSQL_PASSWORD ?? "",
    database: process.env.MYSQL_DATABASE,
    ssl: process.env.MYSQL_SSL === "true" ? { rejectUnauthorized: false } : undefined,
    // MySQL 8+/9 uses caching_sha2_password; without TLS the driver needs the
    // server's public key to complete the handshake.
    allowPublicKeyRetrieval: true,
    multipleStatements: true,
    charset: "utf8mb4",
  });
}
