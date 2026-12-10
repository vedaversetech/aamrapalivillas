"use client";

import { useRef, useState } from "react";
import { ImagePlus, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { Button, Field, Input, Textarea } from "@/components/ui/primitives";
import { NativeSelect, Sheet } from "@/components/ui/overlays";
import { PAYMENT_MODES, UPLOADS_DISABLED } from "@/lib/config";
import { inr, todayISO, villaSlug } from "@/lib/format";
import { compressImage, fileToDataUrl } from "@/lib/image";
import type { Drive } from "@/lib/types";

export function ContributionSheet({ drive, open, onOpenChange }: { drive: Drive | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { user, backend } = useAuth();
  const { addPayment } = useData();
  const [amount, setAmount] = useState(0);
  const [mode, setMode] = useState<(typeof PAYMENT_MODES)[number]>("UPI");
  const [paidOn, setPaidOn] = useState(todayISO());
  const [tid, setTid] = useState("");
  const [note, setNote] = useState("");
  const [proof, setProof] = useState<{ file: File; preview: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!drive) return null;
  const value = amount || drive.amount;

  const pick = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|jpg|webp)$/.test(file.type)) {
      toast.error("Upload a JPG or PNG screenshot.");
      return;
    }
    const compressed = await compressImage(file);
    setProof({ file: compressed, preview: await fileToDataUrl(compressed) });
  };

  const submit = async () => {
    if (!user || !backend) return;
    if (value < 1) return toast.error("Enter the amount you paid.");
    if (tid.replace(/[^a-zA-Z0-9]/g, "").length < 7) return toast.error("Enter a valid transaction ID.");
    if (!proof && !UPLOADS_DISABLED) return toast.error("Attach the payment screenshot.");
    setLoading(true);
    try {
      const normalized = tid.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
      const uploaded = proof
        ? await backend.uploadProof(proof.file, `proofs/${villaSlug(user.villa)}/drive-${normalized}-${Date.now()}.jpg`)
        : null;
      await addPayment({
        villa: user.villa,
        ownerName: user.ownerName,
        email: user.email,
        kind: "drive",
        driveId: drive.id,
        periods: [],
        amount: value,
        paidOn,
        mode,
        tid: normalized,
        note: note || undefined,
        proofUrl: uploaded?.url,
        proofPath: uploaded?.path,
      });
      toast.success(`Contribution for ${drive.title} recorded.`);
      onOpenChange(false);
      setTid("");
      setNote("");
      setProof(null);
      setAmount(0);
    } catch {
      toast.error("Could not record the contribution. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={drive.title} description={drive.description}>
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl bg-[var(--gold-soft)] p-3">
          <span className="text-[22px]">{drive.emoji}</span>
          <div>
            <p className="text-[12px] uppercase tracking-[0.1em] text-[var(--gold-strong)]">
              {drive.kind === "festival" ? "Festival collection" : "Special collection"}
            </p>
            <p className="text-[13px] font-semibold text-[var(--ink)]">
              {drive.flexibleAmount ? `Suggested ${inr(drive.amount)}` : `${inr(drive.amount)} per villa`}
            </p>
          </div>
        </div>

        <Field label="Amount you paid">
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] text-[var(--muted)]">₹</span>
            <Input
              type="number"
              min={1}
              value={value}
              disabled={!drive.flexibleAmount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="pl-8 font-mono"
            />
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Paid on">
            <Input type="date" max={todayISO()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          </Field>
          <Field label="Mode">
            <NativeSelect value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
              {PAYMENT_MODES.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </NativeSelect>
          </Field>
        </div>

        <Field label="Transaction ID / UTR">
          <Input
            value={tid}
            onChange={(e) => setTid(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            className="font-mono"
            placeholder="12-digit UTR"
          />
        </Field>

        <Field label="Note (optional)">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16" maxLength={200} />
        </Field>

        {UPLOADS_DISABLED ? (
          <p className="rounded-xl bg-[var(--surface-2)] px-3 py-2.5 text-[11.5px] leading-relaxed text-[var(--muted)]">
            Screenshot storage is not available on this host — the office verifies the transaction ID from your bank
            statement instead.
          </p>
        ) : (
        <Field label="Payment proof">
          {proof ? (
            <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={proof.preview} alt="Proof" className="size-16 rounded-lg object-cover" />
              <div className="flex-1 text-[12px] text-[var(--muted)]">{proof.file.name}</div>
              <button onClick={() => setProof(null)} className="rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--surface-3)]">
                <X className="size-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => fileRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--border-strong)] py-6 text-[13px] text-[var(--muted)]"
            >
              <Upload className="size-4" /> Upload screenshot
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
        </Field>
        )}

        <Button full loading={loading} onClick={submit}>
          <ImagePlus className="size-4" /> Record contribution
        </Button>
      </div>
    </Sheet>
  );
}
