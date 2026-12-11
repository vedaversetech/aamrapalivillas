"use client";

import { useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, BadgeCheck, Clock3, ExternalLink, Printer, Share2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/components/providers/data-provider";
import { ThermalReceipt } from "@/components/app/thermal-receipt";
import { Button } from "@/components/ui/primitives";
import { SOCIETY } from "@/lib/config";

export default function ReceiptPage() {
  const { id } = useParams<{ id: string }>();
  const { payments, loading, settings } = useData();
  const payment = payments.find((p) => p.id === id);

  const verifyUrl = useMemo(() => {
    if (!payment) return "";
    const base = (process.env.NEXT_PUBLIC_APP_URL || SOCIETY.url).replace(/\/+$/, "");
    if (!payment.verifyCode) return "";
    const signature = `?k=${payment.verifyCode}`;
    const number = String(payment.id).replace(/-/g, "").slice(-10).toUpperCase();
    return `${base}/verify/${number}${signature}`;
  }, [payment]);

  if (loading) return <div className="mx-auto h-96 max-w-[430px] animate-pulse rounded-2xl bg-[var(--surface-3)]" />;

  if (!payment) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <p className="text-[15px] font-semibold text-[var(--ink)]">Receipt not found</p>
        <p className="mt-1 text-[13px] text-[var(--muted)]">It may have been removed by the society office.</p>
        <Link href="/payments" className="mt-4 inline-block">
          <Button variant="secondary">Back to payments</Button>
        </Link>
      </div>
    );
  }

  const share = async () => {
    const text = `Aamrapali maintenance receipt · Villa ${payment.villa} · ${payment.amount}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Aamrapali receipt", text, url: verifyUrl });
      } else {
        await navigator.clipboard.writeText(verifyUrl);
        toast.success("Verification link copied.");
      }
    } catch {
      // The user closed the share sheet — nothing to report.
    }
  };

  const status = {
    verified: { icon: BadgeCheck, text: "Verified — counts towards paid months" },
    pending: { icon: Clock3, text: "Awaiting office verification" },
    rejected: { icon: XCircle, text: "Rejected — please re-submit with correct details" },
  }[payment.status];
  const StatusIcon = status.icon;

  return (
    <div className="mx-auto max-w-[430px] space-y-4 print:max-w-none">
      <div className="no-print flex items-center justify-between">
        <Link
          href="/payments"
          className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--muted)] hover:text-[var(--ink)]"
        >
          <ArrowLeft className="size-4" /> Back
        </Link>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={share} title="Share verification link">
            <Share2 className="size-4" />
          </Button>
          <Button size="sm" variant="secondary" onClick={() => window.print()}>
            <Printer className="size-4" /> Print
          </Button>
        </div>
      </div>

      <div className="receipt-print">
        <ThermalReceipt payment={payment} settings={settings} verifyUrl={verifyUrl} />
      </div>

      <div className="no-print flex flex-col items-center gap-2">
        <p className="flex items-center gap-1.5 text-center text-[11.5px] text-[var(--muted)]">
          <StatusIcon className="size-3.5" />
          {status.text}
        </p>
        {verifyUrl && (
          <Link
            href={verifyUrl}
            target="_blank"
            className="flex items-center gap-1 text-[11px] font-medium text-[var(--brand)] hover:underline"
          >
            <ExternalLink className="size-3" /> Open the public verification page
          </Link>
        )}
      </div>
    </div>
  );
}
