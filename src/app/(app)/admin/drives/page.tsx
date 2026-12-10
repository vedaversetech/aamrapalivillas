"use client";

import { useState } from "react";
import { Pencil, Plus, Sparkles, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData, driveProgress } from "@/components/providers/data-provider";
import { Badge, Button, Card, EmptyState, Field, Input, Progress, Skeleton, Textarea } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader, NativeSelect, Switch } from "@/components/ui/overlays";
import { formatDate, inr, todayISO } from "@/lib/format";
import type { Drive } from "@/lib/types";
import { uid } from "@/lib/utils";

const emojis = ["🎉", "🪔", "🎊", "🌺", "🛗", "🎨", "🏏", "🕉️", "🎄", "💧"];

const blank = (): Drive => ({
  id: uid("drive_"),
  title: "",
  description: "",
  kind: "festival",
  amount: 500,
  flexibleAmount: true,
  dueDate: todayISO(),
  emoji: "🎉",
  active: true,
  createdBy: "",
  createdAt: new Date().toISOString(),
});

export default function AdminDrivesPage() {
  const { user } = useAuth();
  const { drives, payments, loading, saveDrive, removeDrive } = useData();
  const [draft, setDraft] = useState<Drive | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Drive | null>(null);

  if (loading) return <Skeleton className="h-96 rounded-2xl" />;

  const save = async () => {
    if (!draft) return;
    if (draft.title.trim().length < 3) return toast.error("Give the drive a title.");
    if (draft.amount < 0) return toast.error("Amount cannot be negative.");
    setSaving(true);
    try {
      await saveDrive({ ...draft, createdBy: draft.createdBy || user?.id || "", title: draft.title.trim() });
      toast.success("Drive saved.");
      setDraft(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Society office</p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Collection drives</h2>
          <p className="mt-1 max-w-[58ch] text-[13px] text-[var(--muted)]">
            Festival and special collections sit beside maintenance — owners pay them the same way, with their own
            receipts and reporting.
          </p>
        </div>
        <Button onClick={() => setDraft(blank())}>
          <Plus className="size-4" /> New drive
        </Button>
      </div>

      {drives.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<Sparkles className="size-5" />}
            title="No drives yet"
            description="Create a festival collection or a one-off society expense and every villa can contribute in seconds."
            action={<Button size="sm" onClick={() => setDraft(blank())}>Create the first drive</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {drives.map((drive) => {
            const progress = driveProgress(payments, drive);
            const goal = drive.amount * 51 || 1;
            return (
              <Card key={drive.id} className="p-4">
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--gold-soft)] text-[20px]">
                    {drive.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-[13.5px] font-semibold text-[var(--ink)]">{drive.title}</h3>
                      <Badge tone={drive.active ? "gold" : "muted"}>{drive.active ? "Open" : "Closed"}</Badge>
                      <Badge tone="muted">{drive.kind}</Badge>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[12px] text-[var(--muted)]">{drive.description || "—"}</p>
                    <p className="mt-1 text-[11px] text-[var(--muted)]">
                      {inr(drive.amount)}
                      {drive.flexibleAmount ? "+" : " fixed"} · due {formatDate(drive.dueDate)}
                    </p>
                  </div>
                </div>
                <Progress className="mt-3" value={(progress.collected / goal) * 100} />
                <div className="mt-2 flex items-center justify-between text-[11.5px] text-[var(--muted)]">
                  <span className="flex items-center gap-1">
                    <Users className="size-3" /> {progress.contributors}/51 villas
                  </span>
                  <span className="font-mono font-semibold text-[var(--ink)]">{inr(progress.collected)}</span>
                </div>
                <div className="mt-3 flex gap-1.5">
                  <Button size="sm" variant="secondary" full onClick={() => setDraft(drive)}>
                    <Pencil className="size-3.5" /> Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    full
                    onClick={async () => {
                      await saveDrive({ ...drive, active: !drive.active });
                      toast.success(drive.active ? "Drive closed." : "Drive reopened.");
                    }}
                  >
                    {drive.active ? "Close" : "Reopen"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(drive)} aria-label="Delete">
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!draft} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent>
          <DialogHeader
            title={draft?.title ? "Edit drive" : "New collection drive"}
            description="Owners see this immediately. Keep the description short and clear."
          />
          {draft && (
            <div className="space-y-3">
              <Field label="Title">
                <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Ganesh Chaturthi Celebration" maxLength={80} />
              </Field>
              <Field label="Description">
                <Textarea
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="min-h-20"
                  maxLength={400}
                  placeholder="What is this collection for?"
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Type">
                  <NativeSelect value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as Drive["kind"] })}>
                    <option value="festival">Festival</option>
                    <option value="special">Special / society expense</option>
                  </NativeSelect>
                </Field>
                <Field label="Due date">
                  <Input type="date" value={draft.dueDate} onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })} />
                </Field>
                <Field label="Amount per villa">
                  <Input
                    type="number"
                    value={draft.amount}
                    onChange={(e) => setDraft({ ...draft, amount: Number(e.target.value) })}
                    className="font-mono"
                  />
                </Field>
                <Field label="Icon">
                  <div className="flex flex-wrap gap-1">
                    {emojis.map((emoji) => (
                      <button
                        key={emoji}
                        onClick={() => setDraft({ ...draft, emoji })}
                        className={`grid size-8 place-items-center rounded-lg border text-[15px] ${
                          draft.emoji === emoji ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-[var(--border)]"
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </Field>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3 py-2.5">
                <div>
                  <p className="text-[12.5px] font-medium text-[var(--ink)]">Allow any amount</p>
                  <p className="text-[11px] text-[var(--muted)]">Owners may pay more or less than the suggested amount.</p>
                </div>
                <Switch checked={draft.flexibleAmount} onCheckedChange={(value) => setDraft({ ...draft, flexibleAmount: value })} />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3 py-2.5">
                <div>
                  <p className="text-[12.5px] font-medium text-[var(--ink)]">Open for contributions</p>
                  <p className="text-[11px] text-[var(--muted)]">Close it once the collection is settled.</p>
                </div>
                <Switch checked={draft.active} onCheckedChange={(value) => setDraft({ ...draft, active: value })} />
              </div>
              <div className="flex gap-2 pt-1">
                <Button variant="secondary" full onClick={() => setDraft(null)}>
                  Cancel
                </Button>
                <Button full loading={saving} onClick={save}>
                  Save drive
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirmDelete} onOpenChange={(open) => !open && setConfirmDelete(null)}>
        <DialogContent size="sm">
          <DialogHeader
            title="Delete this drive?"
            description="Contributions already recorded stay in the ledger but lose the drive link. Closing is usually safer."
          />
          <div className="flex gap-2">
            <Button variant="secondary" full onClick={() => setConfirmDelete(null)}>
              Keep
            </Button>
            <Button
              variant="danger"
              full
              onClick={async () => {
                if (!confirmDelete) return;
                await removeDrive(confirmDelete.id);
                toast.success("Drive deleted.");
                setConfirmDelete(null);
              }}
            >
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
