"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Clock, Globe, RefreshCw, Search, ShieldOff, Smartphone, Users } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { DeviceIcon, LiveDot } from "@/components/app/session-card";
import { LocationMap } from "@/components/app/location-map";
import { Avatar, Badge, Button, Card, CardHeader, Divider, EmptyState, Input, Skeleton } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/overlays";
import { formatDate, relativeTime } from "@/lib/format";
import { agentLabel, ipLabel, placeLabel } from "@/lib/session-info";
import type { ActiveSessionAdmin } from "@/lib/types";

type Pending = { kind: "revoke" | "block"; session: ActiveSessionAdmin } | null;

export default function AdminSessionsPage() {
  const { user: me, backend, signOut } = useAuth();
  const { revision } = useData();
  const router = useRouter();

  const [rows, setRows] = useState<ActiveSessionAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending>(null);

  const load = useCallback(async () => {
    if (!backend) return;
    try {
      setRows(await backend.listAllSessions());
    } catch {
      toast.error("Could not load the active sessions. Please retry.");
    } finally {
      setLoading(false);
    }
  }, [backend]);

  useEffect(() => {
    void load();
  }, [load, revision]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      [row.villa, row.ownerName, row.email, row.ip, agentLabel(row), placeLabel(row)]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [rows, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, ActiveSessionAdmin[]>();
    for (const row of filtered) {
      const list = map.get(row.userId) ?? [];
      list.push(row);
      map.set(row.userId, list);
    }
    return [...map.values()];
  }, [filtered]);

  const deviceCount = rows.length;
  const peopleCount = new Set(rows.map((row) => row.userId)).size;
  const mapped = rows.find((row) => row.lat !== null && row.lon !== null);

  const act = async (action: NonNullable<Pending>) => {
    if (!backend) return;
    setBusy(true);
    try {
      if (action.kind === "revoke") {
        await backend.revokeSession(action.session.id, action.session.userId);
        if (action.session.current) {
          setPending(null);
          await signOut();
          toast.success("Signed out of this device.");
          router.replace("/login");
          return;
        }
        toast.success(`Villa ${action.session.villa} signed out on ${agentLabel(action.session)}.`);
      } else {
        await backend.blockSession(action.session.id, action.session.userId);
        toast.success(`Device blocked for villa ${action.session.villa}. It cannot sign in until unblocked.`);
      }
      setPending(null);
      await load();
    } catch {
      toast.error("That action did not go through. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Society office</p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Active sessions</h2>
          <p className="mt-1 text-[12.5px] text-[var(--muted)]">
            Who is signed in right now, from where, and on what. Revoke or block anything suspicious.
          </p>
        </div>
        <Button variant="secondary" onClick={() => void load()} loading={loading && deviceCount === 0}>
          <RefreshCw className="size-4" /> Refresh
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat icon={<Users className="size-4" />} label="Signed-in people" value={String(peopleCount)} />
        <Stat icon={<Smartphone className="size-4" />} label="Active devices" value={String(deviceCount)} />
        <Stat
          icon={<Clock className="size-4" />}
          label="Most recent activity"
          value={rows[0] ? relativeTime(rows[0].lastSeenAt ?? rows[0].createdAt) : "—"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader
            title="Live devices"
            subtitle={`${grouped.length} account${grouped.length === 1 ? "" : "s"} · updates automatically`}
            action={
              <div className="relative w-full max-w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--muted)]" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Villa, owner, IP…"
                  className="h-9 pl-8 text-[12.5px]"
                />
              </div>
            }
          />
          <div className="space-y-4 p-5 pt-4">
            {loading ? (
              <>
                <Skeleton className="h-24 rounded-2xl" />
                <Skeleton className="h-24 rounded-2xl" />
                <Skeleton className="h-24 rounded-2xl" />
              </>
            ) : grouped.length === 0 ? (
              <EmptyState
                icon={<Users className="size-6" />}
                title="Nobody is signed in"
                description={search ? "No account matches that search." : "Sessions appear here the moment someone signs in."}
              />
            ) : (
              grouped.map((sessions) => {
                const head = sessions[0];
                return (
                  <div key={head.userId} className="rounded-2xl border border-[var(--border)]">
                    <div className="flex flex-wrap items-center gap-2.5 border-b border-[var(--border)] px-3 py-2.5">
                      <Avatar name={head.ownerName} className="size-8" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-[var(--ink)]">
                          Villa {head.villa} · {head.ownerName}
                        </p>
                        <p className="truncate text-[11px] text-[var(--muted)]">{head.email}</p>
                      </div>
                      <Badge tone={sessions.length > 1 ? "brand" : "muted"}>
                        {sessions.length} device{sessions.length === 1 ? "" : "s"}
                      </Badge>
                    </div>
                    <div className="divide-y divide-[var(--border)]">
                      {sessions.map((session) => (
                        <div key={session.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--surface-2)] text-[var(--muted)]">
                            <DeviceIcon device={session.device} className="size-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center gap-1.5 text-[12.5px] font-medium text-[var(--ink)]">
                              {agentLabel(session)}
                              {session.current && (
                                <Badge tone="success">
                                  <LiveDot /> You
                                </Badge>
                              )}
                            </p>
                            <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-[var(--muted)]">
                              <Globe className="size-2.5" />
                              <span className="font-mono">{ipLabel(session.ip)}</span>
                              <span aria-hidden>·</span>
                              <span>{placeLabel(session)}</span>
                              <span aria-hidden>·</span>
                              <span>seen {relativeTime(session.lastSeenAt ?? session.createdAt)}</span>
                            </p>
                          </div>
                          <div className="flex shrink-0 gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busy}
                              onClick={() => setPending({ kind: "revoke", session })}
                            >
                              <ShieldOff className="size-3.5" /> {session.current ? "Sign out" : "Revoke"}
                            </Button>
                            {!session.current && (
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={busy}
                                className="text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                                onClick={() => setPending({ kind: "block", session })}
                              >
                                <Ban className="size-3.5" /> Block
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Where sign-ins happen" subtitle="Approximate area of the latest known location" />
            <div className="p-5 pt-4">
              {mapped ? (
                <LocationMap
                  lat={mapped.lat as number}
                  lon={mapped.lon as number}
                  label={`Villa ${mapped.villa} · ${placeLabel(mapped)}`}
                  className="h-44"
                />
              ) : (
                <p className="rounded-xl border border-dashed border-[var(--border-strong)] px-3 py-8 text-center text-[12px] text-[var(--muted)]">
                  Location is only recorded for public IP addresses. Sessions on the society Wi-Fi or a local network
                  show the IP instead.
                </p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="How blocking works" subtitle="Two steps, both reversible" />
            <div className="space-y-3 p-5 pt-4 text-[12.5px] leading-relaxed text-[var(--muted)]">
              <p>
                <span className="font-semibold text-[var(--ink)]">Revoke</span> signs that one browser out
                immediately. The owner can sign in again with the password.
              </p>
              <p>
                <span className="font-semibold text-[var(--ink)]">Block</span> does the same and remembers the browser,
                so its next sign-in is refused until it is unblocked from the owner&apos;s Security page.
              </p>
              <p className="rounded-lg bg-[var(--surface-2)] px-3 py-2 text-[11.5px]">
                Every revoke and block is written to the audit trail under your name
                {me?.ownerName ? ` (${me.ownerName})` : ""}, so the office always knows who acted.
              </p>
            </div>
          </Card>
        </div>
      </div>

      <Dialog open={pending !== null} onOpenChange={(open) => !open && !busy && setPending(null)}>
        <DialogContent size="sm">
          {pending && (
            <>
              <DialogHeader
                title={pending.kind === "block" ? "Block this device?" : "Revoke this session?"}
                description={
                  pending.kind === "block"
                    ? "The device is signed out now and refused at the next sign-in for this account until it is unblocked."
                    : "The device is signed out immediately. The owner must sign in again with their password."
                }
              />
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-[12.5px]">
                <p className="flex items-center justify-between gap-2">
                  <span className="text-[var(--muted)]">Account</span>
                  <span className="font-medium text-[var(--ink)]">
                    Villa {pending.session.villa} · {pending.session.ownerName}
                  </span>
                </p>
                <p className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="text-[var(--muted)]">Device</span>
                  <span className="text-[11.5px] text-[var(--ink)]">{agentLabel(pending.session)}</span>
                </p>
                <p className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="text-[var(--muted)]">IP / place</span>
                  <span className="text-right text-[11.5px] text-[var(--ink)]">
                    {ipLabel(pending.session.ip)} · {placeLabel(pending.session)}
                  </span>
                </p>
                <p className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="text-[var(--muted)]">Signed in</span>
                  <span className="text-[11.5px] text-[var(--ink)]">
                    {formatDate(pending.session.createdAt, "long")}
                  </span>
                </p>
              </div>
              <Divider className="my-3" />
              <div className="flex gap-2">
                <Button variant="secondary" full disabled={busy} onClick={() => setPending(null)}>
                  Cancel
                </Button>
                <Button variant="danger" full loading={busy} onClick={() => act(pending)}>
                  {pending.kind === "block" ? (
                    <>
                      <Ban className="size-4" /> Block device
                    </>
                  ) : (
                    <>
                      <ShieldOff className="size-4" /> Revoke
                    </>
                  )}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card className="flex items-center gap-3 p-3.5">
      <span className="grid size-9 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-strong)]">
        {icon}
      </span>
      <div>
        <p className="text-[10.5px] uppercase tracking-[0.1em] text-[var(--muted)]">{label}</p>
        <p className="font-mono text-[15px] font-semibold text-[var(--ink)]">{value}</p>
      </div>
    </Card>
  );
}
