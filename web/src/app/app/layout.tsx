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
    else if (!me.company) router.replace(me.user.role === "reviewer" ? "/review" : "/setup");
  }, [loading, me, router]);

  if (loading || !me?.company)
    return <div className="theme-dark flex min-h-screen items-center justify-center text-hivis"><Spinner className="h-8 w-8" /></div>;

  const tabs = [
    { href: "/app", label: t(lang, "capture"), icon: Icon.Upload },
    { href: "/app/history", label: t(lang, "receipts"), icon: Icon.Receipt },
    { href: "/app/documents", label: t(lang, "papers"), icon: Icon.Doc },
  ];

  return (
    <div className="theme-dark min-h-[100dvh]">
      <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 bg-[#0f1115]/85 px-4 pb-3 pt-4 backdrop-blur-md">
          <div className="shrink-0 whitespace-nowrap"><Logo light /></div>
          <div className="flex min-w-0 items-center gap-2">
            <label className="relative">
              <span className="sr-only">Language</span>
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value as typeof lang)}
                className="appearance-none rounded-full border border-white/15 bg-white/5 py-1.5 pl-3 pr-7 text-sm font-semibold text-white outline-none focus:border-white/40"
              >
                {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
              <svg viewBox="0 0 24 24" className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 fill-none stroke-white/60" strokeWidth="2.5"><path d="M6 9l6 6 6-6" /></svg>
            </label>
            {me.user.role === "owner" ? (
              <>
                <Link href="/dashboard" className="rounded-full bg-white px-3.5 py-1.5 text-sm font-bold text-ink">{t(lang, "openDashboard")}</Link>
                <button onClick={signOut} aria-label={t(lang, "logout")} title={t(lang, "logout")} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-white/80 hover:bg-white/10">
                  <Icon.Logout className="h-[18px] w-[18px]" />
                </button>
              </>
            ) : (
              <button onClick={signOut} className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 px-3 py-1.5 text-sm font-semibold text-white/85 hover:bg-white/10">
                <Icon.Logout className="h-4 w-4" />{t(lang, "logout")}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 pb-32">{children}</main>

        <nav className="pb-safe fixed inset-x-0 bottom-3 z-30 mx-auto max-w-md px-3">
          <div className="grid grid-cols-3 gap-1 rounded-[1.4rem] border border-white/10 bg-[#1c1f26]/95 p-1.5 shadow-float backdrop-blur-md">
            {tabs.map(({ href, label, icon: I }) => {
              const active = path === href;
              return (
                <Link key={href} href={href} className={`flex flex-col items-center gap-1 rounded-2xl py-2.5 text-xs font-bold transition ${active ? "bg-hivis text-ink" : "text-white/55 hover:text-white"}`}>
                  <I className="h-6 w-6" />
                  {label}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
