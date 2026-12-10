"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Ban, History, Info, LogOut, MapPin, ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { BlockedDeviceRow, LiveDot, SessionCard } from "@/components/app/session-card";
import { LocationMap } from "@/components/app/location-map";
import { Badge, Button, Card, CardHeader, Divider, EmptyState, Skeleton } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/overlays";
import { SOCIETY } from "@/lib/config";
import { formatDate, relativeTime } from "@/lib/format";
import { agentLabel, ipLabel, placeLabel } from "@/lib/session-info";
import type { ActiveSession, SessionOverview } from "@/lib/types";

type Pending =
  | { kind: "revoke"; session: ActiveSession }
  | { kind: "block"; session: ActiveSession }
  | { kind: "revokeOthers"; count: number }
  | null;

export default function SecurityPage() {
  const { user, backend, signOut } = useAuth();
  const { revision } = useData();
  const router = useRouter();

  const [overview, setOverview] = useState<SessionOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending>(null);

  const load = useCallback(async () => {
    if (!backend) return;
    try {
      const data = await backend.listSessions();
      setOverview(data);
    } catch {
      toast.error("Could not load your sign-in activity. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [backend]);

  useEffect(() => {
    void load();
  }, [load, revision]);

  const sessions = overview?.sessions ?? [];
  const others = sessions.filter((session) => !session.current);
  const blocks = overview?.blocks ?? [];
  const history = useMemo(() => overview?.history ?? [], [overview]);
  const mapped = useMemo(() => history.find((event) => event.lat !== null && event.lon !== null), [history]);
  const isLiveServer = backend?.mode === "mysql";

  const act = async (action: NonNullable<Pending>) => {
    if (!backend) return;
    setBusy(true);
    try {
      if (action.kind === "revoke") {
        const result = await backend.revokeSession(action.session.id);
        if (action.session.current || result.current) {
          setPending(null);
          await signOut();
          toast.success("Signed out of this device.");
          router.replace("/login");
          return;
        }
        toast.success("Device revoked. That browser is signed out on its next action.");
      } else if (action.kind === "block") {
        await backend.blockSession(action.session.id);
        toast.success("Device blocked and signed out. It cannot sign in until you unblock it.");
      } else {
        const count = await backend.revokeOtherSessions();
        toast.success(
          count ? `${count} other device${count === 1 ? "" : "s"} signed out.` : "No other devices were signed in.",
        );
      }
      setPending(null);
      await load();
    } catch {
      toast.error("That action did not go through. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const unblock = async (id: string) => {
    if (!backend) return;
    setBusy(true);
    try {
      await backend.unblockDevice(id);
      toast.success("Device unblocked. It can sign in again.");
      await load();
    } catch {
      toast.error("Could not unblock that device. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!user) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Security</p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Sign-in activity</h2>
          <p className="mt-1 text-[12.5px] text-[var(--muted)]">
            Every device signed in to Villa {user.villa}. Don&apos;t recognise one? Revoke it and change your password.
          </p>
        </div>
        {others.length > 0 && (
          <Button variant="secondary" onClick={() => setPending({ kind: "revokeOthers", count: others.length })}>
            <ShieldOff className="size-4" /> Sign out {others.length} other device{others.length === 1 ? "" : "s"}
          </Button>
        )}
      </div>

      {!isLiveServer && (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-[11.5px] text-[var(--muted)]">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          Preview mode keeps sessions in this browser only. Connect the live database to see every device, IP address and
          sign-in location.
        </div>
      )}

      <Card>
        <CardHeader
          title="Active devices"
          subtitle={loading ? "Checking your devices…" : `${sessions.length} signed in right now`}
          action={
            <Badge tone="brand">
              <ShieldCheck className="size-3" /> 7-day sliding session
            </Badge>
          }
        />
        <div className="space-y-2 p-5 pt-4">
          {loading ? (
            <>
              <Skeleton className="h-20 rounded-2xl" />
              <Skeleton className="h-20 rounded-2xl" />
            </>
          ) : sessions.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="size-6" />}
              title="No active sessions found"
              description="Sign in again to start a fresh session."
            />
          ) : (
            sessions.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                busy={busy}
                onRevoke={() => setPending({ kind: "revoke", session })}
                onBlock={session.current ? undefined : () => setPending({ kind: "block", session })}
              />
            ))
          )}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Recent sign-ins" subtitle="Newest first · last 10 attempts on this account" />
          <div className="p-5 pt-4">
            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-12 rounded-xl" />
                <Skeleton className="h-12 rounded-xl" />
                <Skeleton className="h-12 rounded-xl" />
              </div>
            ) : history.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border-strong)] px-3 py-6 text-center text-[12.5px] text-[var(--muted)]">
                Sign-in history appears here after your next sign-in.
              </p>
            ) : (
              <ol className="relative space-y-3 border-l border-dashed border-[var(--border-strong)] pl-4">
                {history.map((event, index) => (
                  <li key={event.id} className="relative">
                    <span
                      className="absolute -left-[21px] top-1.5 size-2 rounded-full ring-2 ring-[var(--surface)]"
                      style={{
                        background:
                          event.outcome === "success"
                            ? "var(--success)"
                            : event.outcome === "blocked"
                              ? "var(--danger)"
                              : "var(--warn)",
                      }}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[12.5px] font-semibold text-[var(--ink)]">{agentLabel(event)}</p>
                      {index === 0 && <Badge tone="success">Latest</Badge>}
                      {event.outcome !== "success" && (
                        <Badge tone={event.outcome === "blocked" ? "danger" : "warn"}>
                          {event.outcome === "blocked" ? "Blocked" : "Failed"}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11.5px] text-[var(--muted)]">
                      <span>{formatDate(event.at, "short")}</span>
                      <span aria-hidden>·</span>
                      <span>{relativeTime(event.at)}</span>
                      {event.ip && (
                        <>
                          <span aria-hidden>·</span>
                          <span className="font-mono text-[10.5px]">{event.ip}</span>
                        </>
                      )}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--muted)]">
                      <MapPin className="size-3" />
                      {placeLabel(event)}
                    </p>
                  </li>
                ))}
              </ol>
            )}

            {mapped && (
              <div className="mt-4">
                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--muted)]">
                  Last sign-in area
                </p>
                <LocationMap
                  lat={mapped.lat as number}
                  lon={mapped.lon as number}
                  label={placeLabel(mapped)}
                  className="h-36"
                />
              </div>
            )}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Blocked devices" subtitle="Refused at the next sign-in until unblocked" />
            <div className="space-y-2 p-5 pt-4">
              {loading ? (
                <Skeleton className="h-14 rounded-xl" />
              ) : blocks.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--border-strong)] px-3 py-6 text-center text-[12.5px] text-[var(--muted)]">
                  Nothing blocked. Blocking is useful if you signed in on a shared or lost device.
                </p>
              ) : (
                blocks.map((block) => (
                  <BlockedDeviceRow
                    key={block.id}
                    label={block.label || agentLabel(block)}
                    meta={`${block.device}${block.blockedBy ? ` · blocked by ${block.blockedBy}` : ""}`}
                    createdAt={block.createdAt}
                    busy={busy}
                    onUnblock={() => unblock(block.id)}
                  />
                ))
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Staying safe" subtitle="Three habits that protect your account" />
            <div className="space-y-3 p-5 pt-4 text-[12.5px] leading-relaxed text-[var(--muted)]">
              <p className="flex gap-2">
                <LiveDot className="mt-1.5" />
                <span>
                  The green dot marks the device you are using right now. Anything else on the list is a different
                  phone, tablet or computer.
                </span>
              </p>
              <p className="flex gap-2">
                <History className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  Revoke first, then change your password from{" "}
                  <Link
                    href="/profile"
                    className="font-medium text-[var(--brand-strong)] underline-offset-2 hover:underline"
                  >
                    Profile
                  </Link>{" "}
                  — a new password makes any stolen session far less useful.
                </span>
              </p>
              <p className="flex gap-2">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  Notice something you never did? Revoke it and write to{" "}
                  <a href={`mailto:${SOCIETY.supportEmail}`} className="font-medium text-[var(--brand-strong)]">
                    {SOCIETY.supportEmail}
                  </a>{" "}
                  so the office can check the record.
                </span>
              </p>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-xl bg-[var(--danger-soft)] text-[var(--danger)]">
                  <LogOut className="size-4" />
                </span>
                <div>
                  <p className="text-[13px] font-semibold text-[var(--ink)]">Sign out of this device</p>
                  <p className="text-[11.5px] text-[var(--muted)]">You will need your email and password to return.</p>
                </div>
              </div>
              <Button
                variant="secondary"
                onClick={async () => {
                  await signOut();
                  router.replace("/login");
                }}
              >
                Sign out
              </Button>
            </div>
          </Card>
        </div>
      </div>

      <Dialog open={pending !== null} onOpenChange={(open) => !open && !busy && setPending(null)}>
        <DialogContent size="sm">
          {pending && (
            <>
              <DialogHeader
                title={
                  pending.kind === "revoke"
                    ? pending.session.current
                      ? "Sign out of this device?"
                      : "Revoke this device?"
                    : pending.kind === "block"
                      ? "Block this device?"
                      : `Sign out ${pending.count} other device${pending.count === 1 ? "" : "s"}?`
                }
                description={
                  pending.kind === "block"
                    ? "It is signed out right away and refused at the next sign-in until you unblock it. Only block a device you no longer own or do not recognise."
                    : pending.kind === "revoke"
                      ? "That browser loses access immediately and must sign in again with your password."
                      : "Every other browser and phone is signed out. Only the device you are using now stays signed in."
                }
              />

              {pending.kind !== "revokeOthers" && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-[12.5px]">
                  <p className="flex items-center justify-between gap-2">
                    <span className="text-[var(--muted)]">Device</span>
                    <span className="font-medium text-[var(--ink)]">{agentLabel(pending.session)}</span>
                  </p>
                  <p className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-[var(--muted)]">IP address</span>
                    <span className="font-mono text-[11.5px] text-[var(--ink)]">{ipLabel(pending.session.ip)}</span>
                  </p>
                  <p className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-[var(--muted)]">Place</span>
                    <span className="text-right text-[11.5px] text-[var(--ink)]">{placeLabel(pending.session)}</span>
                  </p>
                  <p className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-[var(--muted)]">Signed in</span>
                    <span className="text-[11.5px] text-[var(--ink)]">
                      {formatDate(pending.session.createdAt, "long")} · {relativeTime(pending.session.createdAt)}
                    </span>
                  </p>
                </div>
              )}

              <Divider className="my-3" />
              <div className="flex gap-2">
                <Button variant="secondary" full disabled={busy} onClick={() => setPending(null)}>
                  Cancel
                </Button>
                <Button
                  variant={pending.kind === "revokeOthers" ? "primary" : "danger"}
                  full
                  loading={busy}
                  onClick={() => act(pending)}
                >
                  {pending.kind === "block" ? (
                    <>
                      <Ban className="size-4" /> Block device
                    </>
                  ) : pending.kind === "revokeOthers" ? (
                    "Sign out others"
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
