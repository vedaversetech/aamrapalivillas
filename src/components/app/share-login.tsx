"use client";

import { useEffect, useMemo, useState } from "react";
import { Copy, KeyRound, MessageCircle, Plus, RefreshCw, Save, Smartphone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { Button, Field, Input, Textarea } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/overlays";
import { MAX_MOBILES, SOCIETY } from "@/lib/config";
import { formatMobile } from "@/lib/format";
import type { User } from "@/lib/types";

/** 98765 43210 → 919876543210, so WhatsApp opens the right chat. */
function whatsappNumber(mobile: string) {
  const digits = mobile.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith("91") && digits.length === 12) return digits;
  return digits;
}

function fill(template: string, values: Record<string, string>) {
  return template.replace(/\{(owner|villa|email|password|url|society)\}/g, (_, key) => values[key] ?? "");
}

/**
 * One panel for the office: correct an owner's contact details, set their
 * password, then send the whole login over WhatsApp in one tap.
 */
export function ShareLogin({
  user,
  open,
  onOpenChange,
  withName = false,
}: {
  user: User | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Office screens can also correct the owner name in the same panel. */
  withName?: boolean;
}) {
  const { backend, user: me } = useAuth();
  const { settings, refresh, updateUserRecord } = useData();
  const canRename = withName && me?.role === "admin";

  const [ownerName, setOwnerName] = useState("");
  const [savedName, setSavedName] = useState("");
  const [email, setEmail] = useState("");
  const [mobiles, setMobiles] = useState<string[]>([]);
  const [newMobile, setNewMobile] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [edited, setEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [setting, setSetting] = useState(false);

  useEffect(() => {
    if (!user) return;
    setOwnerName(user.ownerName);
    setSavedName(user.ownerName);
    setEmail(user.email);
    setMobiles(user.mobiles ?? []);
    setNewMobile("");
    setPassword("");
    setEdited(false);
  }, [user]);

  const rendered = useMemo(
    () =>
      fill(settings.welcomeMessage || "", {
        owner: user?.ownerName ?? "",
        villa: user?.villa ?? "",
        email,
        password: password || "<password>",
        url: (process.env.NEXT_PUBLIC_APP_URL || SOCIETY.url).replace(/\/+$/, ""),
        society: settings.societyName || SOCIETY.name,
      }),
    [settings.welcomeMessage, settings.societyName, user, email, password],
  );

  useEffect(() => {
    if (!edited) setMessage(rendered);
  }, [rendered, edited]);

  if (!user) return null;

  const target = mobiles[0] ?? "";
  const waLink = target
    ? `https://wa.me/${whatsappNumber(target)}?text=${encodeURIComponent(message)}`
    : "";

  const addMobile = () => {
    const digits = newMobile.replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) return toast.error("Enter a 10-digit mobile number.");
    if (mobiles.includes(digits)) return toast.error("That number is already saved.");
    if (mobiles.length >= MAX_MOBILES) return toast.error(`Up to ${MAX_MOBILES} numbers.`);
    setMobiles([...mobiles, digits]);
    setNewMobile("");
  };

  const saveContacts = async () => {
    if (!backend) return;
    const name = ownerName.trim();
    if (canRename && name.length < 3) {
      return toast.error("Enter the full owner name.");
    }
    const renamed = canRename && name !== savedName;
    setSaving(true);
    try {
      if (renamed) {
        await updateUserRecord({ ...user, ownerName: name });
        setSavedName(name);
        toast.success("Owner name updated. Past receipts keep the historical name.");
      }
      await backend.updateProfile(user.id, { email, mobiles });
      toast.success("Contact details saved — the office has been notified of the email change.");
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the contact details.");
    } finally {
      setSaving(false);
    }
  };

  const generate = () => {
    const words = ["Amrapali", "Villa", "Society", "Maintenance", "Receipt"];
    const word = words[Math.floor(Math.random() * words.length)];
    setPassword(`${word}@${Math.floor(1000 + Math.random() * 9000)}`);
    setEdited(false);
  };

  const applyPassword = async () => {
    if (!backend) return;
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
      return toast.error("Use at least 8 characters with a letter and a number.");
    }
    setSetting(true);
    try {
      await backend.setUserPassword(user.id, password);
      toast.success(`Password updated for ${user.ownerName}. Any open sessions were signed out.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not set the password.");
    } finally {
      setSetting(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success("Message copied");
    } catch {
      toast.error("Could not copy. Select the text manually.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader
          title={`Owner & login · Villa ${user.villa}`}
          description="Owner name, contact details, password and the WhatsApp hand-off — all saved in the database. Nothing is sent until you press the button."
        />

        <div className="space-y-4">
          {canRename && (
            <Field label="Owner name" hint="Shown on receipts and reminders. Past receipts keep the old name.">
              <Input value={ownerName} onChange={(event) => setOwnerName(event.target.value)} placeholder="Mr. / Mrs. Full name" />
            </Field>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Login email" hint="This is also where password resets and receipts go.">
              <Input value={email} onChange={(event) => setEmail(event.target.value.trim())} type="email" />
            </Field>
            <Field label="Password" hint="Type one, or generate and set it.">
              <div className="flex gap-2">
                <Input value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Not set" className="font-mono" />
                <Button variant="secondary" size="md" onClick={generate} className="shrink-0" title="Generate">
                  <RefreshCw className="size-4" />
                </Button>
              </div>
            </Field>
          </div>

          <div>
            <p className="mb-1.5 text-[13px] font-medium text-[var(--ink-soft)]">
              Mobile numbers <span className="text-[var(--muted)]">({mobiles.length}/{MAX_MOBILES})</span>
            </p>
            <div className="space-y-2">
              {mobiles.length === 0 && (
                <p className="rounded-lg border border-dashed border-[var(--border-strong)] px-3 py-2 text-[12px] text-[var(--muted)]">
                  No number saved yet — add one to share the login on WhatsApp.
                </p>
              )}
              {mobiles.map((mobile, index) => (
                <div key={mobile} className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2">
                  <Smartphone className="size-3.5 text-[var(--muted)]" />
                  <span className="flex-1 font-mono text-[12.5px] text-[var(--ink)]">{formatMobile(mobile)}</span>
                  {index === 0 && <span className="text-[10.5px] font-semibold text-[var(--brand-strong)]">WhatsApp</span>}
                  <button
                    onClick={() => setMobiles(mobiles.filter((value) => value !== mobile))}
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
                  onChange={(event) => setNewMobile(event.target.value)}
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
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={saving} onClick={saveContacts} disabled={!backend}>
              <Save className="size-4" /> {canRename ? "Save details" : "Save contact details"}
            </Button>
            <Button variant="secondary" loading={setting} onClick={applyPassword} disabled={!password}>
              <KeyRound className="size-4" /> Set password
            </Button>
          </div>

          <Field label="Message" hint="Editable — this exact text goes into WhatsApp.">
            <Textarea value={message} onChange={(event) => { setEdited(true); setMessage(event.target.value); }} className="min-h-40 font-mono text-[12px]" />
          </Field>

          <div className="flex flex-wrap gap-2">
            <a href={waLink || undefined} target="_blank" rel="noreferrer noopener" className={waLink ? "flex-1" : "pointer-events-none flex-1 opacity-50"}>
              <Button full className="bg-[#25D366] text-[#0b2b16] hover:brightness-95">
                <MessageCircle className="size-4" /> Send on WhatsApp
              </Button>
            </a>
            <Button variant="secondary" onClick={copy}>
              <Copy className="size-4" /> Copy
            </Button>
          </div>
          {!target && (
            <p className="text-[11.5px] text-[var(--warn)]">Add a mobile number first — WhatsApp needs one.</p>
          )}
          <p className="text-[11px] leading-relaxed text-[var(--muted)]">
            Set the password <strong>before</strong> sending, otherwise the message would carry an untested password.
            Setting a password also signs that owner out of any open session.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
