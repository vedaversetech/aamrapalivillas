"use client";

import { useMemo, useState } from "react";
import { Flag, MessageSquare, Send, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/components/providers/data-provider";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge, Button, Card, EmptyState, Skeleton, Textarea } from "@/components/ui/primitives";
import { NativeSelect, Sheet } from "@/components/ui/overlays";
import { formatDate, relativeTime } from "@/lib/format";
import type { IssueReport } from "@/lib/types";
import { cn } from "@/lib/utils";

const statusTone = { open: "warn", in_progress: "brand", resolved: "success" } as const;
const statusLabel = { open: "Open", in_progress: "In progress", resolved: "Resolved" } as const;

export default function AdminReportsPage() {
  const { user } = useAuth();
  const { reports, loading, replyReport } = useData();
  const [filter, setFilter] = useState("open");
  const [active, setActive] = useState<IssueReport | null>(null);
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState<IssueReport["status"]>("in_progress");
  const [sending, setSending] = useState(false);

  const filtered = useMemo(() => {
    if (filter === "all") return reports;
    if (filter === "open_only") return reports.filter((r) => r.status === "open");
    if (filter === "open") return reports.filter((r) => r.status !== "resolved");
    return reports.filter((r) => r.status === filter);
  }, [reports, filter]);

  const open = (report: IssueReport) => {
    setActive(report);
    setStatus(report.status === "open" ? "in_progress" : report.status);
    setReply("");
  };

  const send = async () => {
    if (!active || reply.trim().length < 2) return;
    setSending(true);
    try {
      await replyReport(active.id, reply.trim(), status);
      toast.success("Reply sent. The owner sees it in Help & reports.");
      setReply("");
      setActive({ ...active, status, replies: [...active.replies, {
        id: "temp",
        authorId: user?.id ?? "",
        authorName: user?.ownerName ?? "",
        authorRole: user?.role ?? "admin",
        message: reply.trim(),
        at: new Date().toISOString(),
      }] });
    } finally {
      setSending(false);
    }
  };

  if (loading) return <Skeleton className="h-96 rounded-2xl" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Society office</p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Issue inbox</h2>
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            Every shake-to-report lands here with a screenshot, page and device details.
          </p>
        </div>
        <NativeSelect value={filter} onChange={(e) => setFilter(e.target.value)} className="h-10 w-auto">
          <option value="open">Open &amp; in progress</option>
          <option value="open_only">New only</option>
          <option value="resolved">Resolved</option>
          <option value="all">All reports</option>
        </NativeSelect>
      </div>

      {filtered.length === 0 ? (
        <Card className="p-6">
          <EmptyState icon={<Flag className="size-5" />} title="Inbox zero" description="No reports match this filter." />
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((report) => (
            <Card key={report.id} className="p-4">
              <button className="flex w-full items-start gap-3 text-left" onClick={() => open(report)}>
                {report.snapshotUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={report.snapshotUrl}
                    alt=""
                    className="hidden size-16 shrink-0 rounded-lg border border-[var(--border)] object-cover object-top sm:block"
                  />
                ) : (
                  <span className="hidden size-16 shrink-0 place-items-center rounded-lg bg-[var(--surface-3)] text-[var(--muted)] sm:grid">
                    <Flag className="size-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[var(--brand)]">{report.code}</span>
                    <Badge tone={statusTone[report.status]}>{statusLabel[report.status]}</Badge>
                    <span className="text-[11px] text-[var(--muted)]">
                      Villa {report.villa} · {report.userName}
                    </span>
                    <span className="ml-auto text-[11px] text-[var(--muted)]">{relativeTime(report.createdAt)}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[13px] text-[var(--ink)]">{report.message}</p>
                  <p className="mt-1 flex items-center gap-2 text-[11px] text-[var(--muted)]">
                    <span className="rounded bg-[var(--surface-3)] px-1.5 py-0.5 font-mono">{report.page}</span>
                    <span className="flex items-center gap-1">
                      <MessageSquare className="size-3" /> {report.replies.length}
                    </span>
                    {report.context?.viewport && (
                      <span className="flex items-center gap-1">
                        <Smartphone className="size-3" /> {report.context.viewport}
                      </span>
                    )}
                  </p>
                </div>
              </button>
            </Card>
          ))}
        </div>
      )}

      <Sheet
        open={!!active}
        onOpenChange={(open) => !open && setActive(null)}
        title={active ? `Report ${active.code}` : ""}
        description={active ? `Villa ${active.villa} · ${active.userName} · ${active.page}` : undefined}
      >
        {active && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
              <p className="text-[13px] leading-relaxed text-[var(--ink)]">{active.message}</p>
              <p className="mt-2 text-[11px] text-[var(--muted)]">{formatDate(active.createdAt, "full")}</p>
            </div>

            {active.snapshotUrl && (
              <a href={active.snapshotUrl} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={active.snapshotUrl}
                  alt="Reported screen"
                  className="max-h-72 w-full rounded-xl border border-[var(--border)] object-cover object-top"
                />
              </a>
            )}

            {active.context && (
              <div className="rounded-xl border border-[var(--border)] p-3 text-[11px]">
                <p className="mb-1.5 font-semibold uppercase tracking-[0.1em] text-[var(--muted)]">Device context</p>
                <p className="break-all text-[var(--ink-soft)]">{active.context.userAgent}</p>
                <p className="mt-1 font-mono text-[var(--muted)]">
                  {active.context.viewport} · theme {active.context.theme ?? "—"}
                </p>
                {(active.context.errors?.length ?? 0) > 0 && (
                  <div className="mt-2 space-y-1 rounded-lg bg-[var(--danger-soft)] p-2 font-mono text-[10px] text-[var(--danger)]">
                    {active.context.errors?.slice(-3).map((error, i) => (
                      <p key={i} className="break-all">{error}</p>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">Conversation</p>
              <div className="space-y-2">
                {active.replies.length === 0 && (
                  <p className="rounded-lg bg-[var(--surface-2)] px-3 py-2 text-center text-[12px] text-[var(--muted)]">
                    No replies yet.
                  </p>
                )}
                {active.replies.map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      "rounded-xl px-3 py-2",
                      item.authorRole === "owner" ? "mr-6 bg-[var(--surface-3)]" : "ml-6 bg-[var(--brand-soft)]",
                    )}
                  >
                    <p className="text-[11px] font-semibold text-[var(--ink)]">
                      {item.authorName} <span className="font-normal text-[var(--muted)]">· {relativeTime(item.at)}</span>
                    </p>
                    <p className="mt-0.5 text-[12.5px] text-[var(--ink-soft)]">{item.message}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply to the villa owner…" className="min-h-20" maxLength={400} />
              <div className="flex gap-2">
                <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as IssueReport["status"])} className="h-10 w-auto">
                  <option value="in_progress">In progress</option>
                  <option value="resolved">Mark resolved</option>
                  <option value="open">Re-open</option>
                </NativeSelect>
                <Button full loading={sending} onClick={send}>
                  <Send className="size-4" /> Send &amp; update
                </Button>
              </div>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
