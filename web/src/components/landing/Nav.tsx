"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon, Logo } from "@/components/ui";

const links = [
  ["Demo", "#demo"],
  ["Receipts", "#receipts"],
  ["Dashboard", "#dashboard"],
  ["IFTA", "#ifta"],
  ["Renewals", "#renewals"],
  ["Pricing", "#pricing"],
  ["FAQ", "#faq"],
];

/** Floating pill nav: transparent over the dark hero, solid white once you scroll. */
export default function Nav() {
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  const light = true; // dark site: nav text stays light, only the glass gets denser on scroll
  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4 lg:px-8">
      <nav
        className={`mx-auto flex max-w-[1800px] items-center justify-between rounded-2xl px-4 py-3 lg:px-6 transition-all duration-300 sm:px-5 ${
          solid || open ? "border border-white/10 bg-night/85 shadow-float backdrop-blur-xl" : "border border-white/15 bg-white/5 backdrop-blur-md"
        }`}
      >
        <Logo light={light} size="md" />
        <div className={`hidden items-center gap-8 text-[15px] font-medium lg:flex ${light ? "text-white/80" : "text-ink-soft"}`}>
          {links.map(([l, h]) => (
            <a key={h} href={h} className={light ? "hover:text-white" : "hover:text-ink"}>{l}</a>
          ))}
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <span className={`hidden h-9 items-center rounded-full border px-3 text-xs font-semibold sm:flex ${light ? "border-white/40 text-white" : "border-line text-ink-soft"}`}>ਪੰ · हि · EN</span>
          <Link href="/login" className={`hidden px-2 text-[15px] font-semibold sm:inline ${light ? "text-white" : "text-ink"}`}>Sign in</Link>
          <Link href="/login" className="btn-primary px-4 py-2.5 text-sm shadow-lift">Start free</Link>
          <button aria-label="Menu" onClick={() => setOpen(!open)} className={`ml-1 p-1 lg:hidden ${light ? "text-white" : "text-ink"}`}>
            {open ? <Icon.X /> : <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current" strokeWidth="2" strokeLinecap="round"><path d="M4 8h16M4 16h16" /></svg>}
          </button>
        </div>
      </nav>
      {open && (
        <div className="mx-auto mt-2 max-w-[1800px] rounded-2xl border border-white/10 bg-night/95 p-3 text-white shadow-float backdrop-blur-xl lg:hidden">
          {links.map(([l, h]) => (
            <a key={h} href={h} onClick={() => setOpen(false)} className="block rounded-xl px-4 py-3 text-lg font-semibold hover:bg-white/10">{l}</a>
          ))}
          <Link href="/login" className="block rounded-xl px-4 py-3 text-lg font-semibold text-hivis">Sign in</Link>
        </div>
      )}
    </header>
  );
}
