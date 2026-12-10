import type { Payment, Period, PaymentMode } from "./types";
import { monthKey } from "./format";

export interface ImportRow {
  line: number;
  villa: string;
  ownerName: string;
  email: string;
  periods: Period[];
  amount: number;
  paidOn: string;
  mode: PaymentMode;
  tid: string;
  problem?: string;
}

const MONTH_INDEX: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

const MODES = ["UPI", "IMPS", "NEFT", "RTGS", "Cheque", "Cash"];

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += char;
      continue;
    }
    if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell || row.length) {
    row.push(cell);
    if (row.some((value) => value.trim() !== "")) rows.push(row);
  }
  return rows;
}

function normalizeVilla(value: string) {
  const raw = value.trim().replace(/\.0$/, "");
  if (["51", "42_1", "42/1", "421"].includes(raw)) return "42/1";
  return raw;
}

function parseAmount(value: string) {
  const numbers = value.match(/\d+(?:\.\d+)?/g) ?? [];
  return numbers.reduce((sum, n) => sum + Number(n), 0);
}

function parseDate(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return "";
}

function splitList(value: string) {
  return value
    .split(/[,/&]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function headerIndex(headers: string[], needles: string[]) {
  const lower = headers.map((h) => h.toLowerCase().replace(/[^a-z]/g, ""));
  for (const needle of needles) {
    const index = lower.findIndex((h) => h.includes(needle));
    if (index >= 0) return index;
  }
  return -1;
}

/** Converts the Google-Sheet / CSV export into validated import rows. */
export function parseSheetExport(text: string, validVillas: string[]): ImportRow[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const headers = rows[0];

  const cols = {
    villa: headerIndex(headers, ["villano", "villa"]),
    name: headerIndex(headers, ["villaowner", "owner", "name"]),
    email: headerIndex(headers, ["email"]),
    month: headerIndex(headers, ["paidformonth", "month"]),
    year: headerIndex(headers, ["paidforyear", "year"]),
    amount: headerIndex(headers, ["paidamount", "amount"]),
    date: headerIndex(headers, ["paymentdate", "date"]),
    mode: headerIndex(headers, ["paymentmode", "mode"]),
    tid: headerIndex(headers, ["transactionid", "tid", "utr"]),
  };

  if (cols.villa < 0 || cols.month < 0 || cols.amount < 0) return [];

  const out: ImportRow[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const villa = normalizeVilla(row[cols.villa] ?? "");
    const months = splitList(row[cols.month] ?? "");
    const years = splitList(cols.year >= 0 ? row[cols.year] ?? "" : "");
    const paidOn = parseDate(cols.date >= 0 ? row[cols.date] ?? "" : "");
    const tid = (row[cols.tid] ?? "")
      .replace(/^(\d+)\.0+$/, "$1")
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase();
    if (!villa || months.length === 0) continue;

    const yearList = years.length ? years : paidOn ? [paidOn.slice(0, 4)] : [];
    const periods: Period[] = [];
    for (const year of yearList) {
      const y = Number(year);
      if (!Number.isInteger(y) || y < 2015) continue;
      for (const month of months) {
        const index = MONTH_INDEX[month.slice(0, 3).toLowerCase()];
        if (index) periods.push({ year: y, month: index });
      }
    }

    const unique = new Map(periods.map((p) => [monthKey(p), p]));
    const row_ = {
      line: i + 1,
      villa,
      ownerName: (cols.name >= 0 ? row[cols.name] ?? "" : "").trim(),
      email: (cols.email >= 0 ? row[cols.email] ?? "" : "").trim().toLowerCase(),
      periods: [...unique.values()],
      amount: parseAmount(row[cols.amount] ?? ""),
      paidOn: paidOn || `${yearList[0] ?? new Date().getFullYear()}-01-01`,
      mode: (MODES.find((m) => m.toLowerCase() === (row[cols.mode] ?? "").trim().toLowerCase()) ?? "UPI") as PaymentMode,
      tid,
    };

    const problems: string[] = [];
    if (unique.size === 0) problems.push("no valid month/year");
    if (row_.amount <= 0) problems.push("amount missing");
    if (!validVillas.includes(villa)) problems.push(`villa ${villa} not in master list`);
    out.push({ ...row_, problem: problems.length ? problems.join(" · ") : undefined });
  }

  return out;
}

export interface DedupeResult {
  ready: ImportRow[];
  duplicates: { row: ImportRow; reason: string }[];
  invalid: ImportRow[];
}

export function dedupeRows(rows: ImportRow[], existing: Payment[]): DedupeResult {
  const tids = new Set(existing.filter((p) => p.status !== "rejected").map((p) => p.tid.replace(/[^a-zA-Z0-9]/g, "").toUpperCase()));
  const periodKeys = new Set<string>();
  for (const payment of existing) {
    if (payment.kind !== "maintenance" || payment.status === "rejected") continue;
    for (const period of payment.periods) {
      periodKeys.add(`${payment.villa}|${monthKey(period)}`);
    }
  }

  const ready: ImportRow[] = [];
  const duplicates: { row: ImportRow; reason: string }[] = [];
  const invalid: ImportRow[] = [];
  const seenFile = new Set<string>();

  for (const row of rows) {
    if (row.problem) {
      // villa-master misses are still importable, hard data errors are not
      if (row.problem.includes("no valid month") || row.problem.includes("amount missing")) {
        invalid.push(row);
        continue;
      }
    }
    if (row.tid && (tids.has(row.tid) || seenFile.has(row.tid))) {
      duplicates.push({ row, reason: "duplicate transaction ID" });
      continue;
    }
    const clashes = row.periods.filter((p) => periodKeys.has(`${row.villa}|${monthKey(p)}`));
    if (clashes.length) {
      const reason =
        clashes.length === row.periods.length
          ? `already recorded for ${monthKey(clashes[0])}`
          : `partly already recorded (${clashes.map(monthKey).join(", ")}) — split this row and import the missing months`;
      duplicates.push({ row, reason });
      continue;
    }
    if (row.tid) seenFile.add(row.tid);
    row.periods.forEach((p) => periodKeys.add(`${row.villa}|${monthKey(p)}`));
    ready.push(row);
  }

  return { ready, duplicates, invalid };
}
