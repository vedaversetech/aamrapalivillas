"use client";

import { useMemo, useState } from "react";
import { Camera, LifeBuoy, MessageSquare, Send, ShieldQuestion } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import { NativeSelect, Sheet } from "@/components/ui/overlays";
import { relativeTime } from "@/lib/format";
import type { IssueReport } from "@/lib/types";
import { cn } from "@/lib/utils";

const statusTone = { open: "warn", in_progress: "brand", resolved: "success" } as const;
const statusLabel = { open: "Open", in_progress: "In progress", resolved: "Resolved" } as const;
const categoryLabel = {
  bug: "Something broken",
  payment: "Payment issue",
  suggestion: "Suggestion",
  other: "Other",
} as const;

export default function ReportsPage() {
  const { user } = useAuth();
  const { reports, loading, submitReport, replyReport } = useData();
  const [composeOpen, setComposeOpen] = useState(false);
  const [active, setActive] = useState<IssueReport | null>(null);
  const [category, setCategory] = useState<keyof typeof categoryLabel>("bug");
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [replying, setReplying] = useState(false);

  const sorted = useMemo(
    () => [...reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [reports],
  );

  const send = async () => {
    if (message.trim().length < 5) {
      toast.error("Add one line describing the issue.");
      return;
    }
    setSending(true);
    try {
      const report = await submitReport({
        category,
        message: message.trim(),
        page: "/reports",
        snapshot: null,
        context: {
          userAgent: navigator.userAgent,
          viewport: `${window.innerWidth}x${window.innerHeight}`,
        },
      });
      toast.success(`Report ${report.code} sent. The office will reply here.`);
      setComposeOpen(false);
      setMessage("");
    } catch {
      toast.error("Could not send the report.");
    } finally {
      setSending(false);
    }
  };

  const sendReply = async () => {
    if (!active || reply.trim().length < 2) return;
    setReplying(true);
    try {
      await replyReport(active.id, reply.trim());
      setReply("");
      toast.success("Reply added.");
    } catch {
      toast.error("Could not add the reply.");
    } finally {
      setReplying(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-6 w-48" />
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Villa {user?.villa}</p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Help &amp; reports</h2>
          <p className="mt-1 max-w-[56ch] text-[13px] text-[var(--muted)]">
            Shake your phone on any screen to capture the issue instantly, or raise one here.
          </p>
        </div>
        <Button onClick={() => setComposeOpen(true)}>
          <MessageSquare className="size-4" /> New report
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="flex items-center gap-3 p-4">
          <span className="grid size-9 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
            <Camera className="size-4" />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-[var(--ink)]">Shake to report</p>
            <p className="text-[11.5px] text-[var(--muted)]">Screenshot attaches automatically</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <span className="grid size-9 place-items-center rounded-xl bg-[var(--gold-soft)] text-[var(--gold-strong)]">
            <ShieldQuestion className="size-4" />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-[var(--ink)]">Direct to the office</p>
            <p className="text-[11.5px] text-[var(--muted)]">No WhatsApp groups needed</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <span className="grid size-9 place-items-center rounded-xl bg-[var(--surface-3)] text-[var(--muted)]">
            <MessageSquare className="size-4" />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-[var(--ink)]">{sorted.length} reports</p>
            <p className="text-[11.5px] text-[var(--muted)]">
              {sorted.filter((r) => r.status !== "resolved").length} still open
            </p>
          </div>
        </Card>
      </div>

      {sorted.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<LifeBuoy className="size-6" />}
            title="No reports yet"
            description="Something not working or an idea to improve the portal? Tell us — every report gets a tracking ID."
            action={<Button size="sm" onClick={() => setComposeOpen(true)}>Raise a report</Button>}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {sorted.map((report) => (
            <Card key={report.id} className="p-4">
              <button onClick={() => setActive(report)} className="w-full text-left">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[var(--brand)]">{report.code}</span>
                      <Badge tone={statusTone[report.status]}>{statusLabel[report.status]}</Badge>
                      <span className="text-[11px] text-[var(--muted)]">{categoryLabel[report.category]}</span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[13px] text-[var(--ink)]">{report.message}</p>
                    <p className="mt-1 text-[11px] text-[var(--muted)]">
                      {relativeTime(report.createdAt)} · {report.page}
                      {report.replies.length > 0 && ` · ${report.replies.length} repl${report.replies.length === 1 ? "y" : "ies"}`}
                    </p>
                  </div>
                  {report.snapshotUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={report.snapshotUrl}
                      alt="Attached screenshot"
                      className="hidden size-14 rounded-lg border border-[var(--border)] object-cover sm:block"
                    />
                  )}
                </div>
              </button>
            </Card>
          ))}
        </div>
      )}

      <Sheet open={composeOpen} onOpenChange={setComposeOpen} title="New report" description="One line is enough — we add page and device details automatically.">
        <div className="space-y-4">
          <Field label="Type">
            <NativeSelect value={category} onChange={(e) => setCategory(e.target.value as keyof typeof categoryLabel)}>
              {Object.entries(categoryLabel).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="What happened?">
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} placeholder="e.g. Receipt button does nothing on iPhone" />
          </Field>
          <Button full loading={sending} onClick={send}>
            <Send className="size-4" /> Send report
          </Button>
        </div>
      </Sheet>

      <Sheet
        open={!!active}
        onOpenChange={(open) => !open && setActive(null)}
        title={active ? `Report ${active.code}` : ""}
        description={active ? `${categoryLabel[active.category]} · ${active.page}` : undefined}
      >
        {active && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
              <div className="flex items-center justify-between">
                <Badge tone={statusTone[active.status]}>{statusLabel[active.status]}</Badge>
                <span className="text-[11px] text-[var(--muted)]">{relativeTime(active.createdAt)}</span>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--ink)]">{active.message}</p>
            </div>

            {active.snapshotUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={active.snapshotUrl} alt="Reported screen" className="max-h-56 w-full rounded-xl border border-[var(--border)] object-cover object-top" />
            )}

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">Conversation</p>
              {active.replies.length === 0 ? (
                <p className="rounded-lg bg-[var(--surface-2)] px-3 py-3 text-center text-[12.5px] text-[var(--muted)]">
                  No replies yet. The office has been notified.
                </p>
              ) : (
                <div className="space-y-2">
                  {active.replies.map((item) => (
                    <div
                      key={item.id}
                      className={cn(
                        "rounded-xl px-3 py-2",
                        item.authorId === user?.id
                          ? "ml-6 bg-[var(--brand-soft)]"
                          : "mr-6 bg-[var(--surface-3)]",
                      )}
                    >
                      <p className="text-[11px] font-semibold text-[var(--ink)]">
                        {item.authorName}{" "}
                        <span className="font-normal text-[var(--muted)]">· {relativeTime(item.at)}</span>
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-[var(--ink-soft)]">{item.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {active.status !== "resolved" && (
              <div className="space-y-2">
                <Textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Add more detail…" className="min-h-16" maxLength={300} />
                <Button full loading={replying} onClick={sendReply}>
                  <Send className="size-4" /> Send reply
                </Button>
              </div>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}
