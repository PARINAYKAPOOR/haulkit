"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Icon, Logo, Spinner } from "@/components/ui";
import { useSession } from "@/lib/session";
import { LANGS, t } from "@/lib/i18n";

export default function DriverLayout({ children }: { children: React.ReactNode }) {
  const { me, loading, lang, setLang, signOut } = useSession();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (loading) return;
    if (!me) router.replace("/login");
    else if (!me.company) router.replace(me.user.role === "reviewer" || me.user.role === "superadmin" ? "/review" : "/setup");
  }, [loading, me, router]);

  if (loading || !me?.company)
    return <div className="flex min-h-screen items-center justify-center text-cobalt-600"><Spinner className="h-8 w-8" /></div>;

  const tabs = [
    { href: "/app", label: t(lang, "capture"), icon: Icon.Camera },
    { href: "/app/documents", label: t(lang, "documents"), icon: Icon.Doc },
    { href: "/app/history", label: t(lang, "history"), icon: Icon.Clock },
  ];

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col bg-cream">
      <header className="flex items-center justify-between px-4 pb-2 pt-4">
        <Logo />
        <div className="flex items-center gap-2">
          <select
            aria-label="Language"
            value={lang}
            onChange={(e) => setLang(e.target.value as any)}
            className="rounded-full border border-line bg-white px-3 py-1.5 text-sm font-semibold"
          >
            {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
          {me.user.role === "owner" ? (
            <Link href="/dashboard" className="rounded-full bg-ink px-3 py-1.5 text-sm font-semibold text-white">{t(lang, "openDashboard")}</Link>
          ) : (
            <button onClick={signOut} className="rounded-full px-2 py-1.5 text-sm font-semibold text-ink-soft">{t(lang, "logout")}</button>
          )}
        </div>
      </header>
      <main className="flex-1 px-4 pb-28">{children}</main>
      <nav className="pb-safe fixed inset-x-0 bottom-3 z-20 mx-auto max-w-md px-3">
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-ink-night p-1.5 shadow-float">
          {tabs.map(({ href, label, icon: I }) => {
            const active = path === href;
            return (
              <Link key={href} href={href} className={`flex flex-col items-center gap-1 rounded-xl py-2 text-xs font-semibold transition ${active ? "bg-hivis text-ink" : "text-white/60 hover:text-white"}`}>
                <I className="h-6 w-6" />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
