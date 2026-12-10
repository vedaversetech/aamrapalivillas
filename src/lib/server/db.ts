import "server-only";
import mysql, { type Pool, type RowDataPacket, type ResultSetHeader } from "mysql2/promise";
import { COLUMN_MIGRATIONS, DATA_MIGRATIONS, SCHEMA_STATEMENTS } from "./schema";

let pool: Pool | null = null;
let schemaReady: Promise<void> | null = null;

export function mysqlConfigured() {
  return Boolean(
    process.env.MYSQL_HOST &&
      process.env.MYSQL_DATABASE &&
      (process.env.MYSQL_USER || process.env.MYSQL_USERNAME),
  );
}

function createPool() {
  return mysql.createPool({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT ?? 3306),
    user: process.env.MYSQL_USER ?? process.env.MYSQL_USERNAME,
    password: process.env.MYSQL_PASSWORD ?? "",
    database: process.env.MYSQL_DATABASE,
    // Hostinger shared MySQL rarely supports more than a handful of connections.
    connectionLimit: Number(process.env.MYSQL_POOL_SIZE ?? 6),
    waitForConnections: true,
    queueLimit: 0,
    timezone: "Z",
    dateStrings: true,
    charset: "utf8mb4",
    // A single TLS toggle keeps Hostinger (no TLS) and managed MySQL (TLS) working.
    ssl: process.env.MYSQL_SSL === "true" ? { rejectUnauthorized: false } : undefined,
    // Required for MySQL 8/9 `caching_sha2_password` over a non-TLS connection
    // (Hostinger's MariaDB uses native auth and ignores this).
    allowPublicKeyRetrieval: true,
  });
}

/**
 * Everything in this app stores time as UTC ("YYYY-MM-DD HH:MM:SS"). MySQL's
 * NOW() uses the server time zone, which is UTC on Hostinger but rarely UTC on
 * a developer machine — pinning the session zone keeps both in step.
 */
function pinUtc(pool: Pool) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (pool as any).on("connection", (connection: { query: (sql: string, cb?: () => void) => void }) => {
    connection.query("SET time_zone = '+00:00'", () => undefined);
  });
  return pool;
}

export function db(): Pool {
  if (!mysqlConfigured()) {
    throw new Error("MySQL is not configured. Set MYSQL_HOST, MYSQL_DATABASE, MYSQL_USER and MYSQL_PASSWORD.");
  }
  if (!pool) pool = pinUtc(createPool());
  return pool;
}

/** Creates any missing tables on first use — safe to call on every request. */
export async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const connection = db();
      for (const statement of SCHEMA_STATEMENTS) {
        await connection.query(statement);
      }
      await applyColumnMigrations(connection);
      for (const statement of DATA_MIGRATIONS) {
        await connection.query(statement);
      }
      // Default settings row so reads never fail on a fresh database.
      const { DEFAULT_SETTINGS } = await import("../config");
      await connection.query("INSERT IGNORE INTO settings (id, data) VALUES (1, ?)", [
        JSON.stringify(DEFAULT_SETTINGS),
      ]);
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

/** Adds columns that were introduced after an installation was created. */
async function applyColumnMigrations(connection: Pool) {
  const [existing] = await connection.query<RowDataPacket[]>(
    "SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()",
  );
  const present = new Set(existing.map((row) => `${String(row.t)}.${String(row.c)}`));
  for (const migration of COLUMN_MIGRATIONS) {
    for (const column of migration.columns) {
      if (present.has(`${migration.table}.${column.name}`)) continue;
      await connection.query(`ALTER TABLE \`${migration.table}\` ADD COLUMN ${column.ddl}`);
    }
  }
}

export async function rows<T = RowDataPacket>(sql: string, params: unknown[] = []): Promise<T[]> {
  await ensureSchema();
  const [result] = await db().query<T[] & RowDataPacket[]>(sql, params);
  return result as T[];
}

export async function one<T = RowDataPacket>(sql: string, params: unknown[] = []): Promise<T | null> {
  const result = await rows<T>(sql, params);
  return result[0] ?? null;
}

export async function run(sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
  await ensureSchema();
  const [result] = await db().query<ResultSetHeader>(sql, params);
  return result;
}

/** Cheap counter every write bumps; clients poll it to know when to re-fetch. */
export async function bumpRevision() {
  await run("UPDATE meta SET v = CAST(v AS UNSIGNED) + 1 WHERE k = 'revision'");
}

export async function currentRevision(): Promise<number> {
  const row = await one<{ v: string }>("SELECT v FROM meta WHERE k = 'revision'");
  return Number(row?.v ?? 1);
}

export function parseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "object") return value as T;
  try {
    return JSON.parse(String(value)) as T;
  } catch {
    return fallback;
  }
}

/** MySQL DATETIME → ISO string the client understands. */
export function iso(value: unknown): string | undefined {
  if (!value) return undefined;
  if (value instanceof Date) return value.toISOString();
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)) {
    return `${text.replace(" ", "T")}.000Z`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return `${text}T00:00:00.000Z`;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

export function dateOnly(value: unknown): string {
  if (!value) return new Date().toISOString().slice(0, 10);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}
