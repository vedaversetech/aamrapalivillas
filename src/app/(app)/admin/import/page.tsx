"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  DatabaseZap,
  FileSpreadsheet,
  Info,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/components/providers/data-provider";
import { Button, Card, CardHeader, Divider, EmptyState, Skeleton } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/overlays";
import { inr, periodsLabel } from "@/lib/format";
import { dedupeRows, parseSheetExport, type DedupeResult } from "@/lib/migrate";
import villasData from "@/data/villas.json";

const villas = villasData as { number: string; name: string }[];

export default function ImportPage() {
  const { payments, loading, importPayments } = useData();
  const [result, setResult] = useState<DedupeResult | null>(null);
  const [fileName, setFileName] = useState("");
  const [parsing, setParsing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file?: File) => {
    if (!file) return;
    setParsing(true);
    setFileName(file.name);
    try {
      const text = await file.text();
      const rows = parseSheetExport(text, villas.map((v) => v.number));
      if (!rows.length) {
        toast.error("No rows could be read. Export the sheet as CSV and try again.");
        setResult(null);
        return;
      }
      setResult(dedupeRows(rows, payments));
    } catch {
      toast.error("Could not read that file.");
    } finally {
      setParsing(false);
    }
  };

  const run = async () => {
    if (!result) return;
    setImporting(true);
    try {
      const count = await importPayments(
        result.ready.map((row) => ({
          villa: row.villa,
          ownerName: row.ownerName || villas.find((v) => v.number === row.villa)?.name || "",
          email: row.email,
          kind: "maintenance" as const,
          periods: row.periods,
          amount: row.amount,
          paidOn: row.paidOn,
          mode: row.mode,
          tid: row.tid || `MIG-${row.line}-${row.villa}`,
          source: "migration" as const,
        })),
      );
      setDone(count);
      setConfirm(false);
      toast.success(`${count} ${count === 1 ? "record" : "records"} imported and verified.`);
    } catch {
      toast.error("Import failed part-way. Re-run — duplicates are skipped automatically.");
    } finally {
      setImporting(false);
    }
  };

  if (loading) return <Skeleton className="h-96 rounded-2xl" />;

  return (
    <div className="space-y-4">
      <div>
        <Link href="/admin/settings" className="mb-2 flex items-center gap-1 text-[12.5px] font-medium text-[var(--muted)] hover:text-[var(--ink)]">
          <ArrowLeft className="size-3.5" /> Back to settings
        </Link>
        <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">One-time migration</p>
        <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Import old maintenance records</h2>
        <p className="mt-1 max-w-[62ch] text-[13px] text-[var(--muted)]">
          Bring the Google Sheet history into the portal. Nothing is written until you review the dry run.
        </p>
      </div>

      <Card className="p-5">
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleFile(e.dataTransfer.files[0]);
          }}
          className="rounded-xl border-2 border-dashed border-[var(--border-strong)] p-6 text-center"
        >
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)]">
            <FileSpreadsheet className="size-5" />
          </span>
          <p className="mt-2 text-[14px] font-semibold text-[var(--ink)]">
            {fileName || "Drop the CSV export from the maintenance sheet"}
          </p>
          <p className="mt-0.5 text-[12px] text-[var(--muted)]">
            Google Sheets → File → Download → Comma-separated values (.csv)
          </p>
          <div className="mt-3 flex justify-center gap-2">
            <Button size="sm" loading={parsing} onClick={() => fileRef.current?.click()}>
              <Upload className="size-3.5" /> Choose CSV
            </Button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
        </div>

        <div className="mt-4 grid gap-2 text-[11.5px] text-[var(--muted)] sm:grid-cols-3">
          <p className="flex items-start gap-1.5">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-[var(--brand)]" />
            Duplicate transaction IDs and months already on record are skipped automatically.
          </p>
          <p className="flex items-start gap-1.5">
            <Info className="mt-0.5 size-3.5 shrink-0 text-[var(--brand)]" />
            Imported records are stored as verified with source “migration”.
          </p>
          <p className="flex items-start gap-1.5">
            <DatabaseZap className="mt-0.5 size-3.5 shrink-0 text-[var(--brand)]" />
            Re-running the same file is safe — it is idempotent.
          </p>
        </div>
      </Card>

      {done !== null && (
        <Card className="flex items-center gap-3 p-4">
          <CheckCircle2 className="size-5 text-[var(--success)]" />
          <div className="flex-1">
            <p className="text-[13px] font-semibold text-[var(--ink)]">
              {done} {done === 1 ? "record" : "records"} imported
            </p>
            <p className="text-[11.5px] text-[var(--muted)]">Owners can now see their full history in My payments.</p>
          </div>
          <Link href="/admin/villas">
            <Button size="sm" variant="secondary">Check villas</Button>
          </Link>
        </Card>
      )}

      {result && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <p className="text-[11.5px] text-[var(--muted)]">Ready to import</p>
              <p className="mt-1 font-mono text-[22px] font-bold text-[var(--success)]">{result.ready.length}</p>
            </Card>
            <Card className="p-4">
              <p className="text-[11.5px] text-[var(--muted)]">Already on record</p>
              <p className="mt-1 font-mono text-[22px] font-bold text-[var(--warn)]">{result.duplicates.length}</p>
            </Card>
            <Card className="p-4">
              <p className="text-[11.5px] text-[var(--muted)]">Needs fixing</p>
              <p className="mt-1 font-mono text-[22px] font-bold text-[var(--danger)]">{result.invalid.length}</p>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Dry run preview"
              subtitle={`First ${Math.min(15, result.ready.length)} of ${result.ready.length} rows`}
              action={
                <Button size="sm" disabled={!result.ready.length} onClick={() => setConfirm(true)}>
                  <Upload className="size-3.5" /> Import {result.ready.length}
                </Button>
              }
            />
            <div className="overflow-x-auto p-3">
              {result.ready.length === 0 ? (
                <EmptyState title="Nothing new to import" description="Everything in this file is already recorded." />
              ) : (
                <table className="w-full min-w-[640px] text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[10.5px] uppercase tracking-[0.08em] text-[var(--muted)]">
                      <th className="px-2 py-2 font-medium">Villa</th>
                      <th className="px-2 py-2 font-medium">Owner</th>
                      <th className="px-2 py-2 font-medium">Period</th>
                      <th className="px-2 py-2 font-medium">Paid on</th>
                      <th className="px-2 py-2 font-medium">TID</th>
                      <th className="px-2 py-2 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.ready.slice(0, 15).map((row) => (
                      <tr key={`${row.line}-${row.tid}`} className="border-b border-[var(--border)]/60">
                        <td className="px-2 py-2 font-mono text-[11.5px] text-[var(--brand)]">#{row.villa}</td>
                        <td className="px-2 py-2 text-[var(--ink)]">{row.ownerName || "—"}</td>
                        <td className="px-2 py-2 text-[var(--ink-soft)]">{periodsLabel(row.periods)}</td>
                        <td className="px-2 py-2 text-[var(--muted)]">{row.paidOn}</td>
                        <td className="px-2 py-2 font-mono text-[10.5px] text-[var(--muted)]">{row.tid || "—"}</td>
                        <td className="px-2 py-2 text-right font-mono text-[var(--ink)]">{inr(row.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Card>

          {(result.invalid.length > 0 || result.duplicates.length > 0) && (
            <Card className="p-4">
              <p className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ink)]">
                <AlertTriangle className="size-4 text-[var(--warn)]" /> Rows that will be skipped
              </p>
              <div className="max-h-40 space-y-1 overflow-y-auto text-[11.5px]">
                {[...result.invalid.map((r) => ({ row: r, reason: r.problem })), ...result.duplicates].map((item, i) => (
                  <div key={i} className="flex items-center gap-2 rounded bg-[var(--surface-2)] px-2 py-1">
                    <span className="font-mono text-[10px] text-[var(--muted)]">line {item.row.line}</span>
                    <span className="text-[var(--ink-soft)]">villa {item.row.villa}</span>
                    <span className="truncate text-[var(--muted)]">{item.reason}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent size="sm">
          <DialogHeader
            title={`Import ${result?.ready.length ?? 0} records?`}
            description="They will appear as verified in every owner's history and in the ledger. Duplicates are skipped."
          />
          <div className="rounded-xl bg-[var(--surface-2)] p-3 text-[12px] text-[var(--muted)]">
            Total value <span className="font-mono font-semibold text-[var(--ink)]">
              {inr(result?.ready.reduce((sum, r) => sum + r.amount, 0) ?? 0)}
            </span>
          </div>
          <div className="mt-4 flex gap-2">
            <Button variant="secondary" full onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button full loading={importing} onClick={run}>
              Import now
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Divider />
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
        <p className="text-[12px] font-semibold text-[var(--ink)]">Recommended migration checklist</p>
        <ol className="mt-2 list-inside list-decimal space-y-1 text-[11.5px] leading-relaxed text-[var(--muted)]">
          <li>Freeze the old form for new entries (keep it read-only) and take a fresh sheet backup.</li>
          <li>Import once, then compare totals per villa against the sheet&apos;s Monthly Record tab.</li>
          <li>Spot-check 5 random villas and the two boundary months (Dec 2023 and the latest month).</li>
          <li>Only then invite owners to sign in — their history is already waiting for them.</li>
        </ol>
      </div>
    </div>
  );
}
