"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  PlugZap,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Webhook,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { Badge, Button, Card, CardHeader, Divider, Field, Input, Skeleton } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader, Switch } from "@/components/ui/overlays";
import { SOCIETY } from "@/lib/config";
import { relativeTime } from "@/lib/format";
import type { GatewayStatus } from "@/lib/types";

const DASHBOARD_KEYS = "https://dashboard.razorpay.com/app/keys";
const DASHBOARD_WEBHOOKS = "https://dashboard.razorpay.com/app/webhooks";

export default function GatewayPage() {
  const { backend, user } = useAuth();
  const { revision } = useData();

  const [status, setStatus] = useState<GatewayStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const [keyId, setKeyId] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!backend) return;
    try {
      const data = await backend.getGateway();
      setStatus(data);
      setKeyId(data.source === "database" || data.source === "environment" ? "" : "");
      setEnabled(data.configured ? data.enabled : true);
    } catch {
      toast.error("Could not load the gateway status. Please retry.");
    } finally {
      setLoading(false);
    }
  }, [backend]);

  useEffect(() => {
    void load();
  }, [load, revision]);

  const webhookUrl = `${SOCIETY.url.replace(/\/+$/, "")}/api/webhooks/razorpay`;

  const save = async () => {
    if (!backend) return;
    const next: Record<string, string> = {};
    if (keyId && !/^rzp_(test|live)_[A-Za-z0-9]{6,}$/.test(keyId.trim())) {
      next.keyId = "Key IDs start with rzp_test_ or rzp_live_.";
    }
    if (keySecret && keySecret.trim().length < 10) {
      next.keySecret = "That looks too short — copy the whole Key Secret.";
    }
    if (webhookSecret && webhookSecret.trim().length < 6) {
      next.webhookSecret = "That looks too short — copy the secret you set in Razorpay.";
    }
    if (!keyId && !keySecret && !status?.configured) {
      next.keyId = "Enter the Key ID and Key Secret first.";
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const saved = await backend.saveGateway({
        keyId: keyId.trim() || undefined,
        keySecret: keySecret.trim() || undefined,
        webhookSecret: webhookSecret.trim() || undefined,
        enabled,
      });
      setStatus(saved);
      setKeyId("");
      setKeySecret("");
      setWebhookSecret("");
      toast.success(
        saved.enabled
          ? `Gateway live in ${saved.testMode ? "test" : "live"} mode — the pay screen now takes payments.`
          : "Keys saved. The gateway is switched off, so the pay screen stays manual.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the keys. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    if (!backend) return;
    setTesting(true);
    try {
      const tested = await backend.testGateway();
      setStatus(tested);
      toast.success(`Razorpay answered — keys work in ${tested.testMode ? "test" : "live"} mode.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Razorpay rejected the request.");
    } finally {
      setTesting(false);
    }
  };

  const disconnect = async () => {
    if (!backend) return;
    setSaving(true);
    try {
      const cleared = await backend.clearGateway();
      setStatus(cleared);
      setEnabled(true);
      setConfirmClear(false);
      toast.success("Razorpay disconnected. The pay screen is back to the notice until keys are added.");
    } catch {
      toast.error("Could not disconnect. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied`);
    } catch {
      toast.error("Could not copy — select the text manually.");
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-56" />
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  const live = status?.enabled && status.configured;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Society office</p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Payment gateway</h2>
          <p className="mt-1 max-w-[60ch] text-[12.5px] text-[var(--muted)]">
            Paste the Razorpay keys once and the portal starts taking maintenance payments by UPI, card and net banking.
            Keys are stored encrypted on the server and never shown to a browser again.
          </p>
        </div>
        {status && (
          <Badge tone={live ? (status.testMode ? "warn" : "success") : "muted"}>
            {live ? (
              <>
                <ShieldCheck className="size-3" /> {status.testMode ? "Test mode" : "Live"} · on
              </>
            ) : status.configured ? (
              "Configured · switched off"
            ) : (
              "Not connected"
            )}
          </Badge>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr] lg:items-start">
        <Card>
          <CardHeader
            title="Razorpay keys"
            subtitle="From the Razorpay dashboard → Account &amp; Settings → API Keys"
            action={
              <Link href={DASHBOARD_KEYS} target="_blank" rel="noreferrer noopener">
                <Button variant="ghost" size="sm">
                  Open dashboard <ArrowUpRight className="size-3.5" />
                </Button>
              </Link>
            }
          />
          <div className="space-y-4 p-5 pt-4">
            {status?.source === "environment" && (
              <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-[11.5px] leading-relaxed text-[var(--muted)]">
                The server is currently using keys from its environment variables. Anything saved here takes over.
              </p>
            )}

            <Field
              label="Key ID"
              error={errors.keyId}
              hint={status?.configured ? `Saved: ${status.keyIdMasked || "configured"}` : "Starts with rzp_test_ or rzp_live_"}
            >
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
                <Input
                  value={keyId}
                  onChange={(event) => setKeyId(event.target.value.trim())}
                  placeholder={status?.configured ? "Leave blank to keep the saved one" : "rzp_live_XXXXXXXXXXXXXX"}
                  className="pl-10 font-mono text-[12.5px]"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
            </Field>

            <Field
              label="Key Secret"
              error={errors.keySecret}
              hint="Shown only once on Razorpay — paste it now, it cannot be read back"
            >
              <Input
                type="password"
                value={keySecret}
                onChange={(event) => setKeySecret(event.target.value)}
                placeholder={status?.configured ? "Saved — leave blank to keep it" : "Paste the secret"}
                className="font-mono text-[12.5px]"
                autoComplete="new-password"
              />
            </Field>

            <Field
              label="Webhook secret"
              error={errors.webhookSecret}
              hint="Optional but recommended: it lets Razorpay confirm payments even if the browser closes"
            >
              <div className="relative">
                <Webhook className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
                <Input
                  type="password"
                  value={webhookSecret}
                  onChange={(event) => setWebhookSecret(event.target.value)}
                  placeholder={status?.webhookConfigured ? "Saved — leave blank to keep it" : "Any long random string"}
                  className="pl-10 font-mono text-[12.5px]"
                  autoComplete="new-password"
                />
              </div>
            </Field>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] px-3 py-2.5">
              <div>
                <p className="text-[13px] font-medium text-[var(--ink)]">Accept online payments</p>
                <p className="text-[11.5px] text-[var(--muted)]">
                  Off means owners see &ldquo;pay at the office&rdquo; instead of the checkout.
                </p>
              </div>
              <Switch checked={enabled} onCheckedChange={setEnabled} id="gateway-enabled" />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button onClick={save} loading={saving} disabled={!user}>
                <Check className="size-4" /> Save &amp; activate
              </Button>
              <Button variant="secondary" onClick={test} loading={testing} disabled={!status?.configured}>
                <PlugZap className="size-4" /> Test connection
              </Button>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--muted)]">
              &ldquo;Save &amp; activate&rdquo; asks Razorpay to confirm the keys before switching payments on, so a typo
              can never break the pay screen.
            </p>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Connection" subtitle="What the server is using right now" />
            <div className="space-y-2.5 p-5 pt-4 text-[12.5px]">
              <Row label="Provider" value="Razorpay" />
              <Row label="Status" value={live ? (status?.testMode ? "Test mode" : "Live") : "Not taking payments"} />
              <Row label="Key" value={status?.keyIdMasked || "—"} mono />
              <Row label="Webhook secret" value={status?.webhookConfigured ? "Saved" : "Not set"} />
              <Row label="Source" value={status?.source === "database" ? "This portal" : status?.source === "environment" ? "Server env" : "—"} />
              {status?.verifiedAt && (
                <Row label="Last verified" value={`${relativeTime(status.verifiedAt)}${status.verifiedBy ? ` · ${status.verifiedBy}` : ""}`} />
              )}
              {status?.updatedBy && <Row label="Last saved by" value={status.updatedBy} />}
            </div>
            {status?.configured && (
              <>
                <Divider />
                <div className="p-4">
                  <Button variant="ghost" size="sm" className="text-[var(--danger)] hover:bg-[var(--danger-soft)]" onClick={() => setConfirmClear(true)}>
                    <Trash2 className="size-3.5" /> Disconnect Razorpay
                  </Button>
                </div>
              </>
            )}
          </Card>

          <Card>
            <CardHeader title="Webhook" subtitle="Tells the portal about payments even if the tab closes" />
            <div className="space-y-3 p-5 pt-4">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                <p className="text-[10.5px] uppercase tracking-[0.1em] text-[var(--muted)]">Endpoint URL</p>
                <div className="mt-1 flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-[var(--ink)]">{webhookUrl}</code>
                  <Button variant="ghost" size="sm" onClick={() => copy(webhookUrl, "Webhook URL")}>
                    <Copy className="size-3.5" />
                  </Button>
                </div>
              </div>
              <ol className="space-y-1.5 text-[11.5px] leading-relaxed text-[var(--muted)]">
                <li>
                  1. Razorpay dashboard → <span className="font-medium text-[var(--ink)]">Settings → Webhooks → Add new webhook</span>.
                </li>
                <li>2. Paste the URL above.</li>
                <li>
                  3. Events: <span className="font-mono text-[11px] text-[var(--ink)]">payment.captured</span> (add{" "}
                  <span className="font-mono text-[11px] text-[var(--ink)]">payment.failed</span> if you want failure alerts).
                </li>
                <li>4. Set a secret, then paste the same secret in the form and save.</li>
              </ol>
              <Link href={DASHBOARD_WEBHOOKS} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--brand-strong)]">
                Open webhook settings <ExternalLink className="size-3" />
              </Link>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                <ShieldAlert className="size-4" />
              </span>
              <p className="text-[11.5px] leading-relaxed text-[var(--muted)]">
                Start in <span className="font-medium text-[var(--ink)]">test mode</span> with{" "}
                <span className="font-mono text-[11px]">rzp_test_</span> keys and a ₹1 payment. Razorpay&apos;s live keys
                only unlock after your website is verified, so switching later is just a key change here.
              </p>
            </div>
          </Card>
        </div>
      </div>

      <Dialog open={confirmClear} onOpenChange={(open) => !open && !saving && setConfirmClear(false)}>
        <DialogContent size="sm">
          <DialogHeader
            title="Disconnect Razorpay?"
            description="The stored keys are deleted and the pay screen stops taking online payments immediately. You can paste new keys at any time."
          />
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-[12.5px] text-[var(--muted)]">
            Records already paid online stay exactly as they are — nothing is deleted from the ledger.
          </div>
          <div className="mt-4 flex gap-2">
            <Button variant="secondary" full onClick={() => setConfirmClear(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="danger" full loading={saving} onClick={disconnect}>
              <Trash2 className="size-4" /> Disconnect
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[var(--muted)]">{label}</span>
      <span className={`truncate text-right text-[var(--ink)] ${mono ? "font-mono text-[11.5px]" : ""}`}>{value}</span>
    </div>
  );
}
