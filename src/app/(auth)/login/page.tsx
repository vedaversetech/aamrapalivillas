import { Suspense } from "react";
import { CheckCircle2, Lock, Receipt, ShieldCheck, Smartphone } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";
import { Barcode, ReceiptPaper } from "@/components/auth/receipt-paper";
import { Logo } from "@/components/brand/logo";
import { SOCIETY } from "@/lib/config";

const highlights = [
  { icon: Receipt, title: "One receipt per payment", body: "Generated the moment money is received and emailed to you." },
  { icon: Smartphone, title: "Pay online in seconds", body: "UPI, card or net banking — verified automatically, no screenshots." },
  { icon: ShieldCheck, title: "Everything in one place", body: "Dues calendar, past receipts, festival drives and society notices." },
];

export default function LoginPage() {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-[var(--bg)]">
      <div className="pointer-events-none absolute -left-32 -top-32 size-[520px] rounded-full bg-[var(--gold)] opacity-[0.13] blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 right-0 size-[520px] rounded-full bg-[var(--brand)] opacity-[0.12] blur-3xl" />
      <div className="grain pointer-events-none absolute inset-0 opacity-40" />

      <div className="relative mx-auto grid min-h-dvh max-w-6xl items-center gap-10 px-4 pb-10 pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-16">
        <section className="hidden lg:block">
          <div className="mb-8">
            <Logo className="h-[74px] w-[215px]" priority />
            <p className="mt-2.5 max-w-[38ch] text-[10.5px] font-semibold uppercase leading-relaxed tracking-[0.13em] text-[var(--muted)]">
              {SOCIETY.name}
              <br />
              Villa Owners Co Op Housing Services Society Ltd.
            </p>
          </div>

          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[11.5px] font-medium text-[var(--muted)]">
            <span className="size-1.5 rounded-full bg-[var(--success)]" />
            Society maintenance portal · since 2023
          </div>

          <h1 className="max-w-[15ch] text-[44px] font-bold leading-[1.05] tracking-[-0.03em] text-[var(--ink)]">
            Maintenance,
            <br />
            minus the
            <span className="relative mx-2 inline-block">
              <span className="relative z-10 text-[var(--brand)]">paperwork.</span>
              <span className="absolute inset-x-0 bottom-1 z-0 h-3 rounded bg-[var(--gold)] opacity-35" />
            </span>
          </h1>

          <p className="mt-5 max-w-[46ch] text-[15px] leading-relaxed text-[var(--ink-soft)]">
            Sign in to pay maintenance, download receipts and follow every society drive — all from one place, on any
            device.
          </p>

          <ul className="mt-8 space-y-4">
            {highlights.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-3">
                <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
                  <Icon className="size-4" />
                </span>
                <div>
                  <p className="text-[13.5px] font-semibold text-[var(--ink)]">{title}</p>
                  <p className="text-[12.5px] leading-snug text-[var(--muted)]">{body}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-9 flex items-center gap-6 border-t border-[var(--border)] pt-5">
            <Stat value="51" label="Villas on record" />
            <Stat value="1,290+" label="Payments migrated" />
            <Stat value="100%" label="Digital receipts" />
          </div>
        </section>

        <section className="mx-auto w-full max-w-[430px]">
          <div className="mb-6 flex flex-col items-center lg:hidden">
            <Logo className="h-[58px] w-[170px]" priority />
            <p className="mt-2 max-w-[34ch] text-center text-[9px] font-semibold uppercase leading-relaxed tracking-[0.12em] text-[var(--muted)]">
              {SOCIETY.name} · Villa Owners Co Op Housing Services Society Ltd.
            </p>
          </div>

          <ReceiptPaper>
            <div className="px-6 pb-6 pt-7">
              <div className="text-center">
                <Logo className="mx-auto h-[52px] w-[152px]" priority />
                <p className="mx-auto mt-2 max-w-[32ch] font-mono text-[9px] uppercase leading-relaxed tracking-[0.14em] text-[var(--muted)]">
                  {SOCIETY.legalName}
                </p>
                <h2 className="mt-1.5 text-[22px] font-bold tracking-tight text-[var(--ink)]">Member sign-in</h2>
                <p className="mt-1 text-[12px] text-[var(--muted)]">
                  Villa owners &amp; society office
                </p>
              </div>

              <div className="my-5 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--muted)]">
                <span className="h-px flex-1 border-t border-dashed border-[var(--border-strong)]" />
                secure entry
                <span className="h-px flex-1 border-t border-dashed border-[var(--border-strong)]" />
              </div>

              <Suspense fallback={<div className="h-72" />}>
                <LoginForm />
              </Suspense>

              <div className="my-5 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--muted)]">
                <span className="h-px flex-1 border-t border-dashed border-[var(--border-strong)]" />
                new here?
                <span className="h-px flex-1 border-t border-dashed border-[var(--border-strong)]" />
              </div>

              <p className="text-center text-[12.5px] leading-relaxed text-[var(--muted)]">
                Your login is created by the society office and linked to your villa.
                <br />
                Write to{" "}
                <a
                  className="font-medium text-[var(--brand)] hover:underline"
                  href={`mailto:${SOCIETY.supportEmail}`}
                >
                  {SOCIETY.supportEmail}
                </a>{" "}
                for access.
              </p>

              <div className="mt-6 flex items-end justify-between gap-4 border-t border-dashed border-[var(--border-strong)] pt-5">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--muted)]">Est.</p>
                  <p className="font-mono text-[15px] font-semibold text-[var(--ink)]">2023</p>
                </div>
                <Barcode className="flex-1 justify-center opacity-70" />
                <div className="text-right">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--muted)]">Portal</p>
                  <p className="font-mono text-[11px] font-semibold text-[var(--ink)]">v2.0</p>
                </div>
              </div>
            </div>
          </ReceiptPaper>

          <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[11px] text-[var(--muted)]">
            <Lock className="size-3" />
            Session stays signed in for 7 days on this device.
          </p>

          <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-[var(--muted)]">
            <CheckCircle2 className="size-3" />
            Payments are processed securely by Razorpay · receipts are issued instantly.
          </p>

          <p className="mx-auto mt-4 max-w-[42ch] text-center text-[10.5px] leading-relaxed text-[var(--muted)]">
            © {new Date().getFullYear()} {SOCIETY.legalName} · {SOCIETY.domain}
          </p>

          <p className="mx-auto mt-1.5 flex items-center justify-center gap-1 text-center text-[10.5px] text-[var(--muted)]">
            Design &amp; maintained by{" "}
            <a
              href="https://vedaverse.tech"
              target="_blank"
              rel="noreferrer noopener"
              className="font-semibold text-[var(--brand)] underline-offset-2 hover:underline"
            >
              vedaverse.tech
            </a>
          </p>
        </section>
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="font-mono text-[19px] font-semibold text-[var(--ink)]">{value}</p>
      <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--muted)]">{label}</p>
    </div>
  );
}
