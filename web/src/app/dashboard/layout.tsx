"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Icon, Logo, Spinner } from "@/components/ui";
import { homeFor, useSession } from "@/lib/session";

const nav = [
  { href: "/dashboard", label: "Overview", icon: Icon.Home },
  { href: "/dashboard/expenses", label: "Expenses", icon: Icon.Receipt },
  { href: "/dashboard/ifta", label: "IFTA", icon: Icon.Map },
  { href: "/dashboard/compliance", label: "Renewals & vault", icon: Icon.Bell },
  { href: "/dashboard/team", label: "Trucks & drivers", icon: Icon.Users },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { me, loading, signOut } = useSession();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (loading) return;
    if (!me) router.replace("/login");
    else if (!me.company || me.user.role !== "owner") router.replace(homeFor(me));
  }, [loading, me, router]);

  if (loading || !me?.company || me.user.role !== "owner")
    return <div className="flex min-h-screen items-center justify-center text-cobalt-600"><Spinner className="h-8 w-8" /></div>;

  return (
    <div className="theme-dark min-h-screen bg-[#0F1115] text-white md:flex">
      {/* Sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-screen w-64 flex-none flex-col bg-ink-night px-4 py-6 text-white md:flex">
        <Logo className="px-2" light />
        <p className="mt-8 truncate px-2 text-xs font-semibold uppercase tracking-wider text-white/40">{me.company.legal_name}</p>
        <nav className="mt-3 space-y-1">
          {nav.map(({ href, label, icon: I }) => (
            <Link key={href} href={href} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${path === href ? "bg-hivis text-ink" : "text-white/70 hover:bg-white/10 hover:text-white"}`}>
              <I className="h-5 w-5" /> {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-2">
          <Link href="/app" className="btn-primary w-full"><Icon.Upload className="h-5 w-5" /> Upload receipt</Link>
          <button onClick={signOut} className="w-full rounded-xl px-3 py-2 text-left text-sm font-semibold text-white/50 hover:bg-white/10 hover:text-white">Sign out</button>
        </div>
      </aside>

      {/* Top bar (mobile) */}
      <div className="sticky top-0 z-20 bg-ink-night text-white md:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Logo light />
          <Link href="/app" className="btn-primary px-4 py-2 text-sm"><Icon.Camera className="h-4 w-4" /> Snap</Link>
        </div>
        <div className="flex gap-1 overflow-x-auto px-3 pb-2">
          {nav.map(({ href, label }) => (
            <Link key={href} href={href} className={`flex-none rounded-full px-3 py-1.5 text-sm font-semibold ${path === href ? "bg-hivis text-ink" : "text-white/70"}`}>{label}</Link>
          ))}
        </div>
      </div>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 md:py-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
