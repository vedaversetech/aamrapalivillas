/**
 * MySQL schema — the single source of truth.
 *
 * `npm run db:init` executes these statements, and `npm run db:schema` writes
 * the same array to `database/schema.sql` so the Hostinger phpMyAdmin importer
 * gets an identical schema. Every statement is idempotent.
 */
export const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS villas (
     villa VARCHAR(8) NOT NULL PRIMARY KEY,
     owner_name VARCHAR(120) NOT NULL DEFAULT '',
     extra_vehicles TINYINT UNSIGNED NOT NULL DEFAULT 0,
     vehicles JSON NULL,
     billing_from CHAR(7) NULL,
     updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS users (
     id CHAR(36) NOT NULL PRIMARY KEY,
     villa VARCHAR(8) NOT NULL,
     owner_name VARCHAR(120) NOT NULL DEFAULT '',
     email VARCHAR(190) NOT NULL,
     mobiles JSON NULL,
     role ENUM('owner','coordinator','manager','admin') NOT NULL DEFAULT 'owner',
     active TINYINT(1) NOT NULL DEFAULT 1,
     password_hash VARCHAR(255) NOT NULL,
     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     last_login_at DATETIME NULL,
     UNIQUE KEY uniq_users_email (email),
     KEY idx_users_villa (villa)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS sessions (
     token CHAR(64) NOT NULL PRIMARY KEY,
     public_id CHAR(24) NOT NULL DEFAULT '',
     user_id CHAR(36) NOT NULL,
     ip VARCHAR(45) NOT NULL DEFAULT '',
     user_agent VARCHAR(255) NOT NULL DEFAULT '',
     device VARCHAR(16) NOT NULL DEFAULT '',
     browser VARCHAR(24) NOT NULL DEFAULT '',
     os VARCHAR(24) NOT NULL DEFAULT '',
     city VARCHAR(96) NOT NULL DEFAULT '',
     region VARCHAR(96) NOT NULL DEFAULT '',
     country VARCHAR(96) NOT NULL DEFAULT '',
     lat DECIMAL(9,4) NULL,
     lon DECIMAL(9,4) NULL,
     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     last_seen_at DATETIME NULL,
     expires_at DATETIME NOT NULL,
     KEY idx_sessions_user (user_id),
     KEY idx_sessions_public (public_id)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS login_events (
     id CHAR(24) NOT NULL PRIMARY KEY,
     user_id CHAR(36) NOT NULL,
     at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     outcome ENUM('success','blocked','failed') NOT NULL DEFAULT 'success',
     ip VARCHAR(45) NOT NULL DEFAULT '',
     device VARCHAR(16) NOT NULL DEFAULT '',
     browser VARCHAR(24) NOT NULL DEFAULT '',
     os VARCHAR(24) NOT NULL DEFAULT '',
     user_agent VARCHAR(255) NOT NULL DEFAULT '',
     city VARCHAR(96) NOT NULL DEFAULT '',
     region VARCHAR(96) NOT NULL DEFAULT '',
     country VARCHAR(96) NOT NULL DEFAULT '',
     lat DECIMAL(9,4) NULL,
     lon DECIMAL(9,4) NULL,
     KEY idx_events_user (user_id, at)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS device_blocks (
     id CHAR(24) NOT NULL PRIMARY KEY,
     user_id CHAR(36) NOT NULL,
     device_key CHAR(64) NOT NULL,
     label VARCHAR(190) NOT NULL DEFAULT '',
     device VARCHAR(16) NOT NULL DEFAULT '',
     browser VARCHAR(24) NOT NULL DEFAULT '',
     os VARCHAR(24) NOT NULL DEFAULT '',
     blocked_by_name VARCHAR(120) NOT NULL DEFAULT '',
     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     UNIQUE KEY uniq_block (user_id, device_key)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS password_resets (
     token CHAR(64) NOT NULL PRIMARY KEY,
     user_id CHAR(36) NOT NULL,
     expires_at DATETIME NOT NULL,
     used TINYINT(1) NOT NULL DEFAULT 0,
     KEY idx_resets_user (user_id)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS gateway_config (
     id TINYINT NOT NULL PRIMARY KEY,
     provider VARCHAR(24) NOT NULL DEFAULT 'razorpay',
     key_id VARCHAR(64) NOT NULL DEFAULT '',
     key_secret TEXT NULL,
     webhook_secret TEXT NULL,
     enabled TINYINT(1) NOT NULL DEFAULT 0,
     verified_at DATETIME NULL,
     verified_by VARCHAR(120) NOT NULL DEFAULT '',
     updated_by VARCHAR(120) NOT NULL DEFAULT '',
     updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS payments (
     id CHAR(36) NOT NULL PRIMARY KEY,
     villa VARCHAR(8) NOT NULL,
     owner_name VARCHAR(120) NOT NULL DEFAULT '',
     email VARCHAR(190) NOT NULL DEFAULT '',
     kind ENUM('maintenance','drive') NOT NULL DEFAULT 'maintenance',
     drive_id VARCHAR(64) NULL,
     periods JSON NOT NULL,
     amount DECIMAL(10,2) NOT NULL DEFAULT 0,
     paid_on DATE NOT NULL,
     mode ENUM('UPI','IMPS','NEFT','RTGS','Cheque','Cash') NOT NULL DEFAULT 'UPI',
     tid VARCHAR(64) NOT NULL DEFAULT '',
     proof_url VARCHAR(255) NULL,
     proof_path VARCHAR(255) NULL,
     status ENUM('pending','verified','rejected') NOT NULL DEFAULT 'pending',
     note TEXT NULL,
     reject_reason VARCHAR(255) NULL,
     reviewed_by VARCHAR(120) NULL,
     reviewed_at DATETIME NULL,
     source ENUM('portal','migration','admin','gateway') NOT NULL DEFAULT 'portal',
     gateway_order_id VARCHAR(64) NULL,
     gateway_payment_id VARCHAR(64) NULL,
     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     UNIQUE KEY uniq_payments_tid (tid),
     KEY idx_payments_villa (villa),
     KEY idx_payments_status (status),
     KEY idx_payments_paid_on (paid_on)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS drives (
     id CHAR(36) NOT NULL PRIMARY KEY,
     title VARCHAR(160) NOT NULL,
     description TEXT NULL,
     kind ENUM('festival','special') NOT NULL DEFAULT 'festival',
     amount DECIMAL(10,2) NOT NULL DEFAULT 0,
     flexible_amount TINYINT(1) NOT NULL DEFAULT 0,
     due_date DATE NOT NULL,
     emoji VARCHAR(16) NOT NULL DEFAULT '🎉',
     active TINYINT(1) NOT NULL DEFAULT 1,
     created_by VARCHAR(120) NOT NULL DEFAULT '',
     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS reports (
     id CHAR(36) NOT NULL PRIMARY KEY,
     code VARCHAR(16) NOT NULL,
     villa VARCHAR(8) NOT NULL,
     user_id CHAR(36) NOT NULL,
     user_name VARCHAR(120) NOT NULL DEFAULT '',
     category ENUM('bug','payment','suggestion','other') NOT NULL DEFAULT 'bug',
     message TEXT NOT NULL,
     page VARCHAR(190) NOT NULL DEFAULT '',
     status ENUM('open','in_progress','resolved') NOT NULL DEFAULT 'open',
     snapshot MEDIUMTEXT NULL,
     context JSON NULL,
     replies JSON NULL,
     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     UNIQUE KEY uniq_reports_code (code),
     KEY idx_reports_user (user_id)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS audit (
     id CHAR(36) NOT NULL PRIMARY KEY,
     at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     actor_id CHAR(36) NOT NULL DEFAULT '',
     actor_name VARCHAR(120) NOT NULL DEFAULT '',
     action VARCHAR(64) NOT NULL,
     target VARCHAR(190) NOT NULL DEFAULT '',
     meta TEXT NULL,
     KEY idx_audit_at (at)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS settings (
     id TINYINT NOT NULL PRIMARY KEY,
     data JSON NOT NULL,
     updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS meta (
     k VARCHAR(64) NOT NULL PRIMARY KEY,
     v VARCHAR(255) NOT NULL
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `INSERT IGNORE INTO meta (k, v) VALUES ('revision', '1')`,
];

/**
 * Columns added after the first release. `CREATE TABLE IF NOT EXISTS` never
 * touches an existing table, so these are applied one by one on boot — the
 * schema upgrades itself on Hostinger without anyone touching phpMyAdmin.
 */
export const COLUMN_MIGRATIONS: { table: string; columns: { name: string; ddl: string }[] }[] = [
  {
    // Villas added later start billing from their own month; older rows stay NULL (= ledger start).
    table: "villas",
    columns: [{ name: "billing_from", ddl: "billing_from CHAR(7) NULL" }],
  },
  {
    table: "sessions",
    columns: [
      { name: "public_id", ddl: "public_id CHAR(24) NOT NULL DEFAULT ''" },
      { name: "ip", ddl: "ip VARCHAR(45) NOT NULL DEFAULT ''" },
      { name: "user_agent", ddl: "user_agent VARCHAR(255) NOT NULL DEFAULT ''" },
      { name: "device", ddl: "device VARCHAR(16) NOT NULL DEFAULT ''" },
      { name: "browser", ddl: "browser VARCHAR(24) NOT NULL DEFAULT ''" },
      { name: "os", ddl: "os VARCHAR(24) NOT NULL DEFAULT ''" },
      { name: "city", ddl: "city VARCHAR(96) NOT NULL DEFAULT ''" },
      { name: "region", ddl: "region VARCHAR(96) NOT NULL DEFAULT ''" },
      { name: "country", ddl: "country VARCHAR(96) NOT NULL DEFAULT ''" },
      { name: "lat", ddl: "lat DECIMAL(9,4) NULL" },
      { name: "lon", ddl: "lon DECIMAL(9,4) NULL" },
      { name: "last_seen_at", ddl: "last_seen_at DATETIME NULL" },
    ],
  },
];

/** Statements that must run after the columns exist. Safe to repeat. */
export const DATA_MIGRATIONS: string[] = [
  `UPDATE sessions SET public_id = SUBSTRING(SHA2(token, 256), 1, 24) WHERE public_id = ''`,
];

export function schemaSqlFile() {
  return [
    "-- Aamrapali Resi-Com maintenance portal — MySQL schema",
    "-- Hostinger: hPanel → Databases → phpMyAdmin → SQL tab → paste & run.",
    "--",
    "-- Generated from src/lib/server/schema.ts — edit that file, then run",
    "-- `npm run db:schema` to refresh this copy.",
    "",
    ...SCHEMA_STATEMENTS.map((statement) => `${statement.trim()};`),
    "",
  ].join("\n");
}
