"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Camera, Send, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { Button, Field, Textarea } from "@/components/ui/primitives";
import { NativeSelect, Sheet } from "@/components/ui/overlays";
import { useTheme } from "@/components/providers/theme-provider";
import { saveBlob } from "@/lib/utils";

const errorBuffer: string[] = [];

export function recordRuntimeError(message: string) {
  errorBuffer.push(`${new Date().toISOString()} · ${message}`);
  if (errorBuffer.length > 10) errorBuffer.shift();
}

export function ShakeReporter() {
  const { user } = useAuth();
  const { submitReport } = useData();
  const { resolved } = useTheme();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState("bug");
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const lastShake = useRef(0);

  useEffect(() => {
    const onError = (event: ErrorEvent) => recordRuntimeError(event.message);
    const onRejection = (event: PromiseRejectionEvent) =>
      recordRuntimeError(String(event.reason?.message ?? event.reason));
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  const capture = useCallback(async () => {
    setCapturing(true);
    try {
      const { default: html2canvas } = await import("html2canvas-pro");
      const canvas = await html2canvas(document.body, {
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        scale: Math.min(window.devicePixelRatio, 1.5),
        useCORS: true,
        logging: false,
      });
      const scaled = document.createElement("canvas");
      const ratio = Math.min(1, 900 / canvas.width);
      scaled.width = Math.round(canvas.width * ratio);
      scaled.height = Math.round(canvas.height * ratio);
      scaled.getContext("2d")?.drawImage(canvas, 0, 0, scaled.width, scaled.height);
      setSnapshot(scaled.toDataURL("image/jpeg", 0.6));
    } catch {
      setSnapshot(null);
      toast("Screenshot unavailable — your report can still be sent.");
    } finally {
      setCapturing(false);
    }
  }, []);

  const openSheet = useCallback(async () => {
    setOpen(true);
    void capture();
  }, [capture]);

  useEffect(() => {
    const handler = () => void openSheet();
    window.addEventListener("amrapali:report", handler);
    return () => window.removeEventListener("amrapali:report", handler);
  }, [openSheet]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const onMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc) return;
      const magnitude = Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);
      const now = Date.now();
      if (magnitude > 22 && now - lastShake.current > 2500) {
        lastShake.current = now;
        if (active) void openSheet();
      }
    };
    window.addEventListener("devicemotion", onMotion);
    return () => {
      active = false;
      window.removeEventListener("devicemotion", onMotion);
    };
  }, [openSheet, user]);

  if (!user) return null;

  const submit = async () => {
    if (message.trim().length < 5) {
      toast.error("Add one line describing the issue.");
      return;
    }
    setSubmitting(true);
    try {
      const report = await submitReport({
        category: category as "bug" | "payment" | "suggestion" | "other",
        message: message.trim(),
        page: pathname,
        snapshot,
        context: {
          userAgent: navigator.userAgent,
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          theme: resolved,
          errors: [...errorBuffer],
        },
      });
      toast.success(`Report ${report.code} sent to the society office.`);
      setOpen(false);
      setMessage("");
      setSnapshot(null);
    } catch {
      toast.error("Could not send the report. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      side="bottom"
      title="Report an issue"
      description="We attach this screen, your page and device details so the office can reproduce it."
    >
      <div className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)]">
          {snapshot ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={snapshot} alt="Current screen" className="max-h-40 w-full object-cover object-top" />
          ) : (
            <div className="flex h-28 items-center justify-center gap-2 text-[12.5px] text-[var(--muted)]">
              <Camera className="size-4" />
              {capturing ? "Capturing current screen…" : "Screenshot will be attached"}
            </div>
          )}
        </div>

        <Field label="What happened?">
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="One line is enough — e.g. receipt button does nothing on iPhone"
            maxLength={500}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <NativeSelect value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="bug">Something is broken</option>
              <option value="payment">Payment issue</option>
              <option value="suggestion">Suggestion</option>
              <option value="other">Other</option>
            </NativeSelect>
          </Field>
          <Field label="Page">
            <div className="flex h-11 items-center truncate rounded-xl border border-[var(--border)] bg-[var(--surface-3)] px-3 font-mono text-[12px] text-[var(--muted)]">
              {pathname}
            </div>
          </Field>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-[var(--warn-soft)] px-3 py-2.5 text-[12px] text-[var(--warn)]">
          <TriangleAlert className="size-4 shrink-0" />
          A report ID is generated instantly. You can follow replies under Help &amp; reports.
        </div>

        <div className="flex gap-2">
          <Button variant="secondary" full onClick={() => setOpen(false)}>
            Discard
          </Button>
          <Button full loading={submitting} onClick={submit}>
            <Send className="size-4" /> Send report
          </Button>
        </div>

        {snapshot && (
          <button
            type="button"
            onClick={() => {
              const [, base64] = snapshot.split(",");
              const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
              saveBlob("amrapali-issue.png", new Blob([bytes], { type: "image/png" }));
            }}
            className="text-[12px] font-medium text-[var(--brand)] underline-offset-2 hover:underline"
          >
            Download the screenshot
          </button>
        )}
      </div>
    </Sheet>
  );
}
