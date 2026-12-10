"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Monitor,
  Moon,
  Plus,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { useTheme, type ThemeMode } from "@/components/providers/theme-provider";
import { Avatar, Badge, Button, Card, CardHeader, Divider, Field, Input } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/overlays";
import { MAX_MOBILES, ROLE_LABELS } from "@/lib/config";
import { formatMobile, relativeTime } from "@/lib/format";
import { mobileSchema, passwordSchema, profileSchema, zodErrors } from "@/lib/validation";
import { cn } from "@/lib/utils";

const themeOptions: { mode: ThemeMode; label: string; icon: typeof Sun; body: string }[] = [
  { mode: "light", label: "Light", icon: Sun, body: "Bright paper look" },
  { mode: "system", label: "System", icon: Monitor, body: "Follows your device" },
  { mode: "dark", label: "Dark", icon: Moon, body: "Easy on the eyes" },
];

export default function ProfilePage() {
  const { user, backend, refreshUser, signOut } = useAuth();
  const { summary } = useData();
  const { mode, setMode } = useTheme();
  const router = useRouter();

  const [email, setEmail] = useState(user?.email ?? "");
  const [mobiles, setMobiles] = useState<string[]>(user?.mobiles ?? []);
  const [newMobile, setNewMobile] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({});
  const [pwSaving, setPwSaving] = useState(false);
  const [confirmPw, setConfirmPw] = useState(false);
  const [motionAllowed, setMotionAllowed] = useState(false);

  useEffect(() => {
    if (typeof DeviceMotionEvent !== "undefined" && "requestPermission" in DeviceMotionEvent) {
      setMotionAllowed(false);
    } else {
      setMotionAllowed(true);
    }
  }, []);

  if (!user) return null;

  const dirty = email !== user.email || mobiles.join(",") !== (user.mobiles ?? []).join(",");

  const addMobile = () => {
    const parsed = mobileSchema.safeParse(newMobile);
    if (!parsed.success) {
      setErrors((prev) => ({ ...prev, newMobile: parsed.error.issues[0].message }));
      return;
    }
    if (mobiles.includes(parsed.data)) {
      setErrors((prev) => ({ ...prev, newMobile: "This number is already added." }));
      return;
    }
    if (mobiles.length >= MAX_MOBILES) {
      setErrors((prev) => ({ ...prev, newMobile: `You can add up to ${MAX_MOBILES} numbers.` }));
      return;
    }
    setMobiles([...mobiles, parsed.data]);
    setNewMobile("");
    setErrors((prev) => ({ ...prev, newMobile: "" }));
  };

  const saveProfile = async () => {
    const parsed = profileSchema.safeParse({ email, mobiles });
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error));
      return;
    }
    setSaving(true);
    try {
      await backend?.updateProfile(user.id, parsed.data);
      await refreshUser();
      toast.success("Contact details updated. Any of these can now be used to sign in.");
      setConfirmEmail(false);
    } catch {
      toast.error("Could not update the profile. Sign out and back in, then retry.");
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async () => {
    const next: Record<string, string> = {};
    const parsed = passwordSchema.safeParse(nextPassword);
    if (!parsed.success) Object.assign(next, zodErrors(parsed.error));
    if (nextPassword !== confirmPassword) next.confirm = "Passwords do not match";
    if (!currentPassword) next.current = "Enter your current password";
    setPwErrors(next);
    if (Object.keys(next).length) return;
    setPwSaving(true);
    try {
      await backend?.changePassword(currentPassword, nextPassword);
      toast.success("Password changed successfully.");
      setConfirmPw(false);
      setCurrentPassword("");
      setNextPassword("");
      setConfirmPassword("");
    } catch {
      toast.error("Could not change the password. Check your current password.");
    } finally {
      setPwSaving(false);
    }
  };

  const enableMotion = async () => {
    const request = (DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
    if (request) {
      const result = await request();
      if (result === "granted") {
        setMotionAllowed(true);
        toast.success("Shake-to-report is on.");
      } else {
        toast.error("Motion access was denied. You can still report from the Help page.");
      }
    } else {
      setMotionAllowed(true);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Account</p>
        <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[var(--ink)]">Profile &amp; preferences</h2>
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={user.ownerName} className="size-14 text-[16px]" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[16px] font-semibold text-[var(--ink)]">{user.ownerName}</h3>
              <Badge tone="brand">{ROLE_LABELS[user.role]}</Badge>
              <Badge tone="muted">Villa {user.villa}</Badge>
            </div>
            <p className="mt-0.5 text-[12.5px] text-[var(--muted)]">
              {user.email} · joined {relativeTime(user.createdAt)}
            </p>
          </div>
          <Link
            href="/security"
            className="flex items-center gap-1.5 rounded-xl bg-[var(--surface-2)] px-3 py-2 text-[11.5px] text-[var(--muted)] transition hover:bg-[var(--surface-3)] hover:text-[var(--ink)]"
          >
            <ShieldCheck className="size-3.5 text-[var(--brand)]" />
            Session secured · 7-day sliding
          </Link>
        </div>

        <Divider className="my-4" />

        <div className="grid gap-4 sm:grid-cols-3">
          <MiniStat label="Months paid" value={String(summary.paidCount)} />
          <MiniStat label="Lifetime paid" value={`₹${summary.totalLifetime.toLocaleString("en-IN")}`} />
          <MiniStat label="Pending months" value={String(summary.dueCount)} warn={summary.dueCount > 0} />
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl bg-[var(--surface-2)] px-3 py-2.5 text-[11.5px] text-[var(--muted)]">
          <Lock className="mt-0.5 size-3.5 shrink-0" />
          Owner name and villa number are managed by the society office. Contact them for corrections — this keeps
          payment records tamper-proof.
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Contact details" subtitle="Sign in with your email or any saved mobile number" />
          <div className="space-y-4 p-5 pt-4">
            <Field label="Email address" error={errors.email}>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
                <Input value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10" type="email" />
              </div>
            </Field>

            <div>
              <p className="mb-1.5 text-[13px] font-medium text-[var(--ink-soft)]">
                Mobile numbers{" "}
                <span className="text-[var(--muted)]">
                  ({mobiles.length}/{MAX_MOBILES})
                </span>
              </p>
              <div className="space-y-2">
                {mobiles.length === 0 && (
                  <p className="rounded-lg border border-dashed border-[var(--border-strong)] px-3 py-2 text-[12px] text-[var(--muted)]">
                    No mobile numbers added yet.
                  </p>
                )}
                {mobiles.map((mobile, index) => (
                  <div key={mobile} className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2">
                    <Smartphone className="size-3.5 text-[var(--muted)]" />
                    <span className="flex-1 font-mono text-[12.5px] text-[var(--ink)]">{formatMobile(mobile)}</span>
                    {index === 0 && <Badge tone="brand">Primary</Badge>}
                    <button
                      onClick={() => setMobiles(mobiles.filter((m) => m !== mobile))}
                      className="rounded p-1 text-[var(--muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                      aria-label={`Remove ${mobile}`}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              {mobiles.length < MAX_MOBILES && (
                <div className="mt-2 flex gap-2">
                  <Input
                    value={newMobile}
                    onChange={(e) => setNewMobile(e.target.value)}
                    placeholder="98765 43210"
                    inputMode="numeric"
                    className="h-10 font-mono"
                    maxLength={14}
                  />
                  <Button variant="secondary" size="md" onClick={addMobile} className="h-10 shrink-0">
                    <Plus className="size-4" /> Add
                  </Button>
                </div>
              )}
              {errors.newMobile && <p className="mt-1 text-[12px] text-[var(--danger)]">{errors.newMobile}</p>}
              {errors.mobiles && <p className="mt-1 text-[12px] text-[var(--danger)]">{errors.mobiles}</p>}
            </div>

            <Button full disabled={!dirty} loading={saving} onClick={() => setConfirmEmail(true)}>
              <BadgeCheck className="size-4" /> Save contact details
            </Button>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Appearance" subtitle="Default is your device setting" />
            <div className="grid grid-cols-3 gap-2 p-5 pt-4">
              {themeOptions.map(({ mode: value, label, icon: Icon, body }) => (
                <button
                  key={value}
                  onClick={() => setMode(value)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition",
                    mode === value
                      ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                      : "border-[var(--border)] hover:bg-[var(--surface-2)]",
                  )}
                >
                  <Icon className={cn("size-5", mode === value ? "text-[var(--brand)]" : "text-[var(--muted)]")} />
                  <span className="text-[12px] font-semibold text-[var(--ink)]">{label}</span>
                  <span className="text-[10px] leading-tight text-[var(--muted)]">{body}</span>
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Shake to report" subtitle="Capture the current screen instantly" />
            <div className="flex items-center justify-between gap-3 p-5 pt-4">
              <p className="text-[12.5px] leading-relaxed text-[var(--muted)]">
                Shake your phone anywhere in the portal and a report sheet appears with the screenshot already attached.
              </p>
              {motionAllowed ? (
                <Badge tone="success">Enabled</Badge>
              ) : (
                <Button size="sm" variant="secondary" onClick={enableMotion}>
                  Enable
                </Button>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Password" subtitle="Used for email sign-in" />
            <div className="p-5 pt-4">
              <Button variant="secondary" full onClick={() => setConfirmPw(true)}>
                <KeyRound className="size-4" /> Change password
              </Button>
            </div>
          </Card>

          <Card>
            <CardHeader title="Sign-in activity" subtitle="Devices, IP addresses and last sign-in" />
            <div className="p-5 pt-4">
              <Link href="/security">
                <Button variant="secondary" full>
                  <ShieldCheck className="size-4" /> Review active devices
                </Button>
              </Link>
            </div>
          </Card>
        </div>
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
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

      {/* Email change confirmation */}
      <Dialog open={confirmEmail} onOpenChange={setConfirmEmail}>
        <DialogContent size="sm">
          <DialogHeader
            title="Update contact details?"
            description="Your login email changes immediately. Any saved mobile number can also be used to sign in."
          />
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-[12.5px]">
            <p className="flex items-center justify-between gap-2">
              <span className="text-[var(--muted)]">Email</span>
              <span className="font-medium text-[var(--ink)]">{email}</span>
            </p>
            <p className="mt-1.5 flex items-center justify-between gap-2">
              <span className="text-[var(--muted)]">Mobiles</span>
              <span className="text-right font-mono text-[11.5px] text-[var(--ink)]">
                {mobiles.length ? mobiles.map(formatMobile).join(", ") : "—"}
              </span>
            </p>
          </div>
          <div className="mt-4 flex gap-2">
            <Button variant="secondary" full onClick={() => setConfirmEmail(false)}>
              Cancel
            </Button>
            <Button full loading={saving} onClick={saveProfile}>
              Confirm &amp; save
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Password dialog */}
      <Dialog open={confirmPw} onOpenChange={setConfirmPw}>
        <DialogContent size="sm">
          <DialogHeader title="Change password" description="Choose something you have not used before." />
          <div className="space-y-3">
            <Field label="Current password" error={pwErrors.current}>
              <Input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </Field>
            <Field label="New password" error={pwErrors.form} hint="8+ characters with a letter and a number">
              <Input type="password" value={nextPassword} onChange={(e) => setNextPassword(e.target.value)} />
            </Field>
            <Field label="Confirm new password" error={pwErrors.confirm}>
              <Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            </Field>
          </div>
          <div className="mt-4 flex gap-2">
            <Button variant="secondary" full onClick={() => setConfirmPw(false)}>
              Cancel
            </Button>
            <Button full loading={pwSaving} onClick={savePassword}>
              Update password
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MiniStat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-xl bg-[var(--surface-2)] px-3 py-2.5">
      <p className="text-[10.5px] uppercase tracking-[0.1em] text-[var(--muted)]">{label}</p>
      <p className={cn("mt-0.5 font-mono text-[16px] font-semibold", warn ? "text-[var(--warn)]" : "text-[var(--ink)]")}>
        {value}
      </p>
    </div>
  );
}
