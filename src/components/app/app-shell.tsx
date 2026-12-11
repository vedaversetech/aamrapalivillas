"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Bell,
  CircleUserRound,
  CreditCard,
  Flag,
  Home,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  MonitorSmartphone,
  PartyPopper,
  PlugZap,
  ReceiptText,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { Wordmark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { useAuth } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { Avatar, Badge, Button } from "@/components/ui/primitives";
import { DEMO_MODE, ROLE_LABELS, STAFF_ROLES } from "@/lib/config";
import { inr } from "@/lib/format";
import { cn } from "@/lib/utils";

const ownerNav = [
  { href: "/dashboard", label: "Overview", icon: Home },
  { href: "/pay", label: "Pay maintenance", icon: Wallet },
  { href: "/payments", label: "My payments", icon: ReceiptText },
  { href: "/drives", label: "Festival drives", icon: PartyPopper },
  { href: "/reports", label: "Help & reports", icon: LifeBuoy },
  { href: "/security", label: "Sign-in activity", icon: ShieldCheck },
  { href: "/profile", label: "Profile", icon: CircleUserRound },
];

const staffNav = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/payments", label: "Payments", icon: CreditCard },
  { href: "/admin/villas", label: "Villas & owners", icon: Home },
  { href: "/admin/users", label: "Team & access", icon: Users },
  { href: "/admin/sessions", label: "Active sessions", icon: MonitorSmartphone },
  { href: "/admin/drives", label: "Drives", icon: Sparkles },
  { href: "/admin/reports", label: "Issue inbox", icon: Flag },
  { href: "/admin/gateway", label: "Payment gateway", icon: PlugZap },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const { summary, pendingQueue, reports, settings } = useData();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);

  const isStaff = user && STAFF_ROLES.includes(user.role);
  const inAdmin = pathname.startsWith("/admin");

  const title = useMemo(() => {
    const all = [...ownerNav, ...staffNav];
    const match = all
      .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
      .sort((a, b) => b.href.length - a.href.length)[0];
    return match?.label ?? "Aamrapali";
  }, [pathname]);

  const notifications = useMemo(() => {
    const items: { title: string; body: string; href: string; tone: "brand" | "warn" | "gold" }[] = [];
    if (isStaff && pendingQueue.length) {
      items.push({
        title: `${pendingQueue.length} payment${pendingQueue.length > 1 ? "s" : ""} awaiting verification`,
        body: "Review proofs and confirm entries in the payments queue.",
        href: "/admin/payments",
        tone: "warn",
      });
    }
    if (isStaff) {
      const open = reports.filter((r) => r.status !== "resolved");
      if (open.length) {
        items.push({
          title: `${open.length} open issue report${open.length > 1 ? "s" : ""}`,
          body: "Villa owners are waiting on a response.",
          href: "/admin/reports",
          tone: "brand",
        });
      }
    }
    if (summary.dueCount > 0) {
      items.push({
        title: `${summary.dueCount} month${summary.dueCount > 1 ? "s" : ""} pending`,
        body: `${inr(summary.dueAmount)} outstanding. Clear dues before the ${settings.dueWindowTo}th.`,
        href: "/pay",
        tone: "gold",
      });
    }
    return items;
  }, [isStaff, pendingQueue.length, reports, summary.dueCount, summary.dueAmount, settings.dueWindowTo]);

  if (!user) return null;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-4 pb-4 pt-5">
        <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
          <Wordmark />
        </Link>
        {DEMO_MODE && (
          <p
            className="mt-2.5 rounded-md bg-[var(--warn-soft)] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--warn)]"
            title="Data is stored in this browser only. Switch NEXT_PUBLIC_DATA_MODE to firebase before inviting owners."
          >
            Preview data · this device only
          </p>
        )}
      </div>

      <div className="mx-3 mb-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
        <div className="flex items-center gap-2.5">
          <Avatar name={user.ownerName} />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-[var(--ink)]">{user.ownerName}</p>
            <p className="text-[11.5px] text-[var(--muted)]">
              Villa {user.villa} · {ROLE_LABELS[user.role]}
            </p>
          </div>
        </div>
        {summary.dueCount > 0 ? (
          <Link href="/pay" className="mt-2.5 block" onClick={() => setMobileOpen(false)}>
            <div className="flex items-center justify-between rounded-lg bg-[var(--gold-soft)] px-2.5 py-1.5">
              <span className="text-[11.5px] font-semibold text-[var(--gold-strong)]">Dues pending</span>
              <span className="font-mono text-[11.5px] font-semibold text-[var(--gold-strong)]">
                {inr(summary.dueAmount, { compact: true })}
              </span>
            </div>
          </Link>
        ) : (
          <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-[var(--success-soft)] px-2.5 py-1.5">
            <ShieldCheck className="size-3.5 text-[var(--success)]" />
            <span className="text-[11.5px] font-semibold text-[var(--success)]">All dues cleared</span>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        <p className="px-2 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
          My home
        </p>
        {ownerNav.map((item) => (
          <NavLink key={item.href} {...item} active={pathname === item.href} onClick={() => setMobileOpen(false)} />
        ))}
        {isStaff && (
          <>
            <p className="px-2 pb-1 pt-4 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
              Society office
            </p>
            {staffNav.map((item) => (
              <NavLink
                key={item.href}
                {...item}
                active={pathname === item.href || pathname.startsWith(`${item.href}/`)}
                onClick={() => setMobileOpen(false)}
                badge={
                  item.href === "/admin/payments" && pendingQueue.length
                    ? pendingQueue.length
                    : item.href === "/admin/reports" &&
                        reports.filter((r) => r.status !== "resolved").length
                      ? reports.filter((r) => r.status !== "resolved").length
                      : undefined
                }
              />
            ))}
          </>
        )}
      </nav>

      <div className="border-t border-[var(--border)] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11.5px] font-medium text-[var(--muted)]">Appearance</span>
          <ThemeToggle compact />
        </div>
        <Button
          variant="ghost"
          size="sm"
          full
          className="justify-start"
          onClick={async () => {
            await signOut();
            router.replace("/login");
          }}
        >
          <LogOut className="size-4" /> Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh">
      <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-[268px] border-r border-[var(--border)] bg-[var(--surface)] lg:block">
        {sidebar}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close menu"
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-[86%] max-w-[320px] border-r border-[var(--border)] bg-[var(--surface)] shadow-2xl">
            {sidebar}
          </div>
        </div>
      )}

      <div className="lg:pl-[268px] print:pl-0">
        <header className="no-print sticky top-0 z-30 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_86%,transparent)] backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
            <button
              className="grid size-10 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="size-4.5" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[15px] font-semibold tracking-tight text-[var(--ink)]">
                {inAdmin ? "Society office" : title}
              </h1>
              <p className="hidden text-[12px] text-[var(--muted)] sm:block">
                {inAdmin ? title : `Villa ${user.villa} · ${user.ownerName}`}
              </p>
            </div>

            <div className="relative">
              <button
                onClick={() => setNotifyOpen((v) => !v)}
                className="relative grid size-10 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-soft)] transition hover:text-[var(--ink)]"
                aria-label="Notifications"
              >
                <Bell className="size-4" />
                {notifications.length > 0 && (
                  <span className="absolute right-2 top-2 size-2 rounded-full bg-[var(--danger)] ring-2 ring-[var(--surface)]" />
                )}
              </button>
              {notifyOpen && (
                <>
                  <button className="fixed inset-0 z-10" aria-label="Close" onClick={() => setNotifyOpen(false)} />
                  <div className="absolute right-0 top-12 z-20 w-[320px] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xl">
                    <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                      <p className="text-[13px] font-semibold">Notifications</p>
                      <Badge tone="brand">{notifications.length} new</Badge>
                    </div>
                    <div className="max-h-[320px] overflow-y-auto p-2">
                      {notifications.length === 0 && (
                        <p className="px-3 py-6 text-center text-[13px] text-[var(--muted)]">
                          You are all caught up.
                        </p>
                      )}
                      {notifications.map((item, i) => (
                        <Link
                          key={i}
                          href={item.href}
                          onClick={() => setNotifyOpen(false)}
                          className="block rounded-xl px-3 py-2.5 transition hover:bg-[var(--surface-2)]"
                        >
                          <p className="text-[13px] font-medium text-[var(--ink)]">{item.title}</p>
                          <p className="mt-0.5 text-[12px] leading-snug text-[var(--muted)]">{item.body}</p>
                        </Link>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="hidden sm:block">
              <ThemeToggle />
            </div>

            <Link
              href="/profile"
              className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] py-1 pl-1 pr-3 transition hover:bg-[var(--surface-2)]"
            >
              <Avatar name={user.ownerName} className="size-8" />
              <span className="hidden text-[12.5px] font-medium text-[var(--ink)] md:block">
                {user.ownerName.split(" ").slice(-1)[0]}
              </span>
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-5 lg:pb-12 print:max-w-none print:p-0">{children}</main>
      </div>

      <MobileNav isStaff={!!isStaff} pathname={pathname} />
      <ShakeFab />
    </div>
  );
}

function NavLink({
  href,
  label,
  icon: Icon,
  active,
  onClick,
  badge,
}: {
  href: string;
  label: string;
  icon: typeof Home;
  active: boolean;
  onClick?: () => void;
  badge?: number;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        "group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] font-medium transition-all",
        active
          ? "bg-[var(--brand-soft)] text-[var(--brand-strong)]"
          : "text-[var(--ink-soft)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]",
      )}
    >
      <Icon className={cn("size-4", active ? "text-[var(--brand)]" : "text-[var(--muted)] group-hover:text-[var(--ink-soft)]")} />
      <span className="flex-1 truncate">{label}</span>
      {badge ? (
        <span className="grid min-w-5 place-items-center rounded-full bg-[var(--danger)] px-1.5 py-0.5 text-[10px] font-bold text-white">
          {badge}
        </span>
      ) : null}
    </Link>
  );
}

function MobileNav({ isStaff, pathname }: { isStaff: boolean; pathname: string }) {
  const items = isStaff
    ? [
        { href: "/dashboard", label: "Home", icon: Home },
        { href: "/payments", label: "Payments", icon: ReceiptText },
        { href: "/pay", label: "Pay", icon: Wallet, center: true },
        { href: "/admin", label: "Office", icon: LayoutDashboard },
        { href: "/profile", label: "Profile", icon: CircleUserRound },
      ]
    : [
        { href: "/dashboard", label: "Home", icon: Home },
        { href: "/payments", label: "History", icon: ReceiptText },
        { href: "/pay", label: "Pay", icon: Wallet, center: true },
        { href: "/drives", label: "Drives", icon: PartyPopper },
        { href: "/profile", label: "Profile", icon: CircleUserRound },
      ];
  return (
    <nav className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2 py-1.5">
        {items.map((item) => {
          const active = pathname === item.href;
          if (item.center) {
            return (
              <Link key={item.href} href={item.href} className="flex justify-center">
                <span className="-mt-6 grid size-13 place-items-center rounded-2xl bg-[var(--brand)] text-white shadow-[0_12px_26px_-10px_var(--brand)] pulse-ring">
                  <item.icon className="size-5.5" />
                </span>
              </Link>
            );
          }
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10.5px] font-medium",
                active ? "text-[var(--brand)]" : "text-[var(--muted)]",
              )}
            >
              <item.icon className="size-5" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function ShakeFab() {
  return (
    <button
      type="button"
      data-shake-hint
      onClick={() => window.dispatchEvent(new CustomEvent("amrapali:report"))}
      className="fixed bottom-24 right-4 z-30 hidden size-11 place-items-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] shadow-lg transition hover:text-[var(--ink)] lg:grid lg:bottom-6"
      aria-label="Report an issue"
      title="Report an issue"
    >
      <Flag className="size-4" />
    </button>
  );
}
