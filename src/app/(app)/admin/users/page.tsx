"use client";

import { useMemo, useState } from "react";
import { KeyRound, MessageCircle, Search, ShieldCheck, UserCog } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { ShareLogin } from "@/components/app/share-login";
import { Avatar, Badge, Button, Card, EmptyState, Input, Skeleton } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader, NativeSelect, Switch } from "@/components/ui/overlays";
import { ROLE_LABELS, STAFF_ROLES } from "@/lib/config";
import { formatDate, formatMobile } from "@/lib/format";
import type { Role, User } from "@/lib/types";

const roleOptions: { value: Role; label: string; body: string }[] = [
  { value: "owner", label: "Villa Owner", body: "Own payments, receipts and reports only" },
  { value: "coordinator", label: "Co-ordinator", body: "Can verify payments and reply to reports" },
  { value: "manager", label: "Manager", body: "Full ledger, drives and villa data" },
  { value: "admin", label: "Admin", body: "Everything, including roles & settings" },
];

export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const { users, reports, loading, updateUserRecord } = useData();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("staff");
  const [editing, setEditing] = useState<User | null>(null);
  const [role, setRole] = useState<Role>("owner");
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState<User | null>(null);

  const isAdmin = me?.role === "admin";

  const filtered = useMemo(() => {
    let list = users;
    if (filter === "staff") list = users.filter((u) => STAFF_ROLES.includes(u.role));
    else if (filter === "owners") list = users.filter((u) => u.role === "owner");
    else if (filter === "inactive") list = users.filter((u) => !u.active);
    if (search) {
      const needle = search.toLowerCase();
      list = list.filter(
        (u) => u.villa.includes(needle) || u.ownerName.toLowerCase().includes(needle) || u.email.includes(needle),
      );
    }
    return [...list].sort((a, b) => Number(b.role !== "owner") - Number(a.role !== "owner") || a.villa.localeCompare(b.villa));
  }, [users, filter, search]);

  const counts = useMemo(
    () => ({
      staff: users.filter((u) => STAFF_ROLES.includes(u.role)).length,
      owners: users.filter((u) => u.role === "owner").length,
      inactive: users.filter((u) => !u.active).length,
    }),
    [users],
  );

  const openEditor = (record: User) => {
    if (!isAdmin) {
      toast.error("Only an admin can change roles.");
      return;
    }
    setEditing(record);
    setRole(record.role);
    setActive(record.active);
  };

  const save = async () => {
    if (!editing) return;
    if (editing.id === me?.id && role !== "admin") {
      toast.error("You cannot remove your own admin rights.");
      return;
    }
    setSaving(true);
    try {
      await updateUserRecord({ ...editing, role, active });
      toast.success(`${editing.ownerName} · ${ROLE_LABELS[role]}${active ? "" : " (deactivated)"}`);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Skeleton className="h-96 rounded-2xl" />;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Society office</p>
        <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Team &amp; access</h2>
        <p className="mt-1 max-w-[60ch] text-[13px] text-[var(--muted)]">
          Admin is a villa owner too — villa owners never see this console. Grant manager or co-ordinator rights only to
          people you trust; every change is audited.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-[11.5px] text-[var(--muted)]">Office team</p>
          <p className="mt-1 font-mono text-[20px] font-bold text-[var(--ink)]">{counts.staff}</p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-[11.5px] text-[var(--muted)]">Villa owners</p>
          <p className="mt-1 font-mono text-[20px] font-bold text-[var(--ink)]">{counts.owners}</p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-[11.5px] text-[var(--muted)]">Deactivated</p>
          <p className="mt-1 font-mono text-[20px] font-bold text-[var(--warn)]">{counts.inactive}</p>
        </div>
      </div>

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search villa, owner or email" className="h-10 pl-9" />
          </div>
          <NativeSelect value={filter} onChange={(e) => setFilter(e.target.value)} className="h-10 w-auto">
            <option value="staff">Office team</option>
            <option value="owners">Villa owners</option>
            <option value="all">Everyone</option>
            <option value="inactive">Deactivated</option>
          </NativeSelect>
        </div>
      </Card>

      {!isAdmin && (
        <div className="flex items-center gap-2 rounded-xl bg-[var(--warn-soft)] px-3 py-2.5 text-[12px] text-[var(--warn)]">
          <ShieldCheck className="size-4" /> You can view the team, but only an admin can change roles.
        </div>
      )}

      {filtered.length === 0 ? (
        <Card className="p-6">
          <EmptyState icon={<UserCog className="size-5" />} title="No accounts here" description="Adjust the filter or search." />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((record) => {
            const open = reports.filter((r) => r.userId === record.id && r.status !== "resolved").length;
            return (
              <Card key={record.id} className="p-4">
                <div className="flex items-start gap-3">
                  <Avatar name={record.ownerName} className="size-10" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[13.5px] font-semibold text-[var(--ink)]">{record.ownerName}</p>
                      <Badge tone={record.role === "admin" ? "gold" : record.role === "owner" ? "muted" : "brand"}>
                        {ROLE_LABELS[record.role]}
                      </Badge>
                      {!record.active && <Badge tone="danger">Inactive</Badge>}
                    </div>
                    <p className="mt-0.5 truncate text-[11.5px] text-[var(--muted)]">
                      Villa {record.villa} · {record.email}
                    </p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {record.mobiles.length ? record.mobiles.map(formatMobile).join(" · ") : "no mobile saved"} ·{" "}
                      {record.lastLoginAt ? `last seen ${formatDate(record.lastLoginAt)}` : "never signed in"}
                      {open ? ` · ${open} open report${open > 1 ? "s" : ""}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => openEditor(record)}>
                      <KeyRound className="size-3.5" /> Access
                    </Button>
                    {isAdmin && (
                      <Button size="sm" variant="ghost" onClick={() => setSharing(record)}>
                        <MessageCircle className="size-3.5" /> Login
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ShareLogin user={sharing} open={!!sharing} onOpenChange={(open) => !open && setSharing(null)} />

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader
            title={`Access · ${editing?.ownerName ?? ""}`}
            description="Roles control what appears in the portal. Deactivating blocks sign-in without deleting history."
          />
          <div className="space-y-2">
            {roleOptions.map((option) => (
              <button
                key={option.value}
                onClick={() => setRole(option.value)}
                className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                  role === option.value
                    ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                    : "border-[var(--border)] hover:bg-[var(--surface-2)]"
                }`}
              >
                <span
                  className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border ${
                    role === option.value ? "border-[var(--brand)] bg-[var(--brand)]" : "border-[var(--border-strong)]"
                  }`}
                >
                  {role === option.value && <span className="size-1.5 rounded-full bg-white" />}
                </span>
                <span>
                  <span className="block text-[13px] font-semibold text-[var(--ink)]">{option.label}</span>
                  <span className="block text-[11.5px] text-[var(--muted)]">{option.body}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl border border-[var(--border)] px-3 py-2.5">
            <div>
              <p className="text-[13px] font-medium text-[var(--ink)]">Account active</p>
              <p className="text-[11.5px] text-[var(--muted)]">Inactive accounts cannot sign in.</p>
            </div>
            <Switch checked={active} onCheckedChange={setActive} />
          </div>
          <div className="mt-4 flex gap-2">
            <Button variant="secondary" full onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button full loading={saving} onClick={save}>
              Apply changes
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
