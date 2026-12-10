"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui";
import { useInView, useProgress, useSequence, useTween } from "./motion";

/*
 * The owner's side of Haulkit: what lands on the dashboard while drivers snap receipts.
 * Numbers are sample data. Only expense-side figures are shown (spend, cost per km),
 * because revenue and profit are not tracked yet.
 */

const money = (n: number, cents = true) =>
  `$${n.toLocaleString("en-CA", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;

const TRUCKS = [
  { name: "Truck 1", driver: "Harpreet", base: 4120.4, km: 4210 },
  { name: "Truck 2", driver: "Gurpreet", base: 3486.25, km: 3690 },
  { name: "Truck 3", driver: "Jaspal", base: 1980.1, km: 1940 },
];
const KM = TRUCKS.reduce((s, t) => s + t.km, 0);

/** Expenses that keep arriving from the drivers' phones. `review` = goes to a person first. */
const INCOMING = [
  { truck: 1, vendor: "Husky", where: "Lloydminster", cat: "Fuel", amount: 412.6 },
  { truck: 0, vendor: "Kal Tire", where: "Edmonton", cat: "Tires", amount: 1240, review: true },
  { truck: 2, vendor: "Petro-Pass", where: "Red Deer", cat: "Fuel", amount: 388.9 },
  { truck: 0, vendor: "Peterbilt", where: "Edmonton", cat: "Repairs", amount: 756.3 },
  { truck: 1, vendor: "CAT Scale", where: "Moose Jaw", cat: "Scales", amount: 14.5 },
];

const CATS = [
  { c: "Fuel", v: 58, cls: "bg-hivis" },
  { c: "Repairs", v: 17, cls: "bg-cobalt-500" },
  { c: "Tires", v: 11, cls: "bg-cobalt-300" },
  { c: "Tolls & scales", v: 6, cls: "bg-white/60" },
  { c: "Other", v: 8, cls: "bg-white/25" },
];

const RENEWALS = [
  { what: "Insurance", truck: "Truck 2", days: 28 },
  { what: "CVIP inspection", truck: "Truck 1", days: 41 },
  { what: "IRP cab card", truck: "All trucks", days: 57 },
];

/** Totals after the first `n` incoming expenses have landed. */
function state(n: number) {
  const perTruck = TRUCKS.map((t) => t.base);
  let review = 1;
  for (let i = 0; i < n; i++) {
    const x = INCOMING[i % INCOMING.length];
    perTruck[x.truck] += x.amount;
    if (x.review) review += 1;
  }
  const spend = perTruck.reduce((a, b) => a + b, 0);
  return { perTruck, spend, review, perKm: spend / KM };
}

/* ───────── Hero: a compact owner card that sits where the driver chat does ───────── */

export function OwnerHeroCard() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const a = setTimeout(() => setN(1), 1600);
    const b = setTimeout(() => setN(2), 4200);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  const s = state(n);
  const spend = useTween(s.spend, 900);
  const perKm = useTween(s.perKm, 900);
  const grow = useProgress(true, 1100, 150);
  const max = Math.max(...s.perTruck);
  const last = n > 0 ? INCOMING[(n - 1) % INCOMING.length] : null;

  return (
    <div className="rounded-3xl border border-white/10 bg-night/80 p-5 shadow-float backdrop-blur-md">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-white/45">December · All trucks</p>
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-hivis"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-hivis" />Live</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <p className="text-xs text-white/50">Spend this month</p>
          <p className="font-display text-[1.9rem] font-extrabold tabular-nums tracking-tight">{money(spend, false)}</p>
        </div>
        <div>
          <p className="text-xs text-white/50">Cost per km</p>
          <p className="font-display text-[1.9rem] font-extrabold tabular-nums tracking-tight">{money(perKm)}</p>
        </div>
      </div>

      <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-white/45">Cost by truck</p>
      <div className="mt-2 space-y-2">
        {TRUCKS.map((t, i) => {
          const hot = last?.truck === i;
          return (
            <div key={t.name} className="flex items-center gap-3 text-[13px]">
              <span className="w-16 flex-none text-white/70">{t.name}</span>
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <div className={`h-full rounded-full transition-[width,background-color] duration-700 ${hot ? "bg-hivis" : "bg-cobalt-500"}`} style={{ width: `${(s.perTruck[i] / max) * 100 * grow}%` }} />
              </div>
              <span className="w-20 flex-none text-right font-semibold tabular-nums">{money(s.perTruck[i], false)}</span>
            </div>
          );
        })}
      </div>

      <div className="mt-4 space-y-2">
        {last ? (
          <div key={n} className="flex animate-rise items-center gap-3 rounded-xl bg-white/[0.06] p-2.5 text-[13px]">
            <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-lg ${last.review ? "bg-white text-ink" : "bg-hivis text-ink"}`}>{last.review ? <Icon.Bell className="h-4 w-4" /> : <Icon.Receipt className="h-4 w-4" />}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{last.cat} · {last.vendor}</p>
              <p className="text-white/45">{TRUCKS[last.truck].driver} · {TRUCKS[last.truck].name}{last.review ? " · being checked" : " · just now"}</p>
            </div>
            <span className="font-bold tabular-nums">{money(last.amount)}</span>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-xl bg-white/[0.06] p-2.5 text-[13px] text-white/50">
            <span className="h-8 w-8 flex-none animate-pulse rounded-lg bg-white/10" /> Waiting for the next receipt…
          </div>
        )}
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.06] p-2.5 text-[13px]">
          <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-cobalt-600 text-white"><Icon.Bell className="h-4 w-4" /></span>
          <div className="flex-1"><p className="font-semibold">Insurance · Truck 2</p><p className="text-white/45">Renews in 28 days · driver texted</p></div>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[13px]">
        <span className="text-white/60">Q4 IFTA draft</span>
        <span className="font-semibold text-hivis">Ready Jan 15</span>
      </div>
    </div>
  );
}

/* ───────── Section: the full owner dashboard, filling up live ───────── */

const SIDE = [
  { l: "Overview", i: Icon.Home },
  { l: "Expenses", i: Icon.Receipt },
  { l: "IFTA", i: Icon.Map },
  { l: "Renewals", i: Icon.Bell },
  { l: "Trucks & drivers", i: Icon.Truck },
];

export function DashboardLive() {
  const [ref, inView] = useInView<HTMLDivElement>({ once: false, threshold: 0.3 });
  const [, cycle] = useSequence([2600], inView);
  const n = inView ? cycle + 1 : 0;
  const s = state(Math.min(n, 8)); // totals stop climbing after a few, so the month stays believable
  const spend = useTween(s.spend, 900);
  const perKm = useTween(s.perKm, 900);
  const grow = useProgress(inView, 1300, 200);
  const max = Math.max(...s.perTruck);
  const feed = Array.from({ length: Math.min(n, 4) }, (_, i) => ({ ...INCOMING[(n - 1 - i) % INCOMING.length], k: n - i }));
  const hot = n > 0 ? INCOMING[(n - 1) % INCOMING.length].truck : -1;

  return (
    <div ref={ref} className="overflow-hidden rounded-2xl border border-white/10 bg-night-2 text-white shadow-float">
      {/* window bar */}
      <div className="flex items-center gap-2 border-b border-white/10 bg-night-3 px-4 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-white/20" /><span className="h-2.5 w-2.5 rounded-full bg-white/20" /><span className="h-2.5 w-2.5 rounded-full bg-white/20" />
        <span className="ml-3 text-xs font-semibold text-white/45">Haulkit · Owner dashboard</span>
        <span className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-hivis"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-hivis" />Live</span>
      </div>

      <div className="flex">
        <aside className="hidden w-44 flex-none border-r border-white/10 p-3 md:block">
          {SIDE.map((x, i) => (
            <div key={x.l} className={`mb-1 flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-semibold ${i === 0 ? "bg-hivis text-ink" : "text-white/55"}`}>
              <x.i className="h-3.5 w-3.5" />{x.l}
            </div>
          ))}
        </aside>

        <div className="min-w-0 flex-1 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-lg font-extrabold tracking-tight">December · All trucks</p>
            <span className="rounded-full border border-white/15 px-3 py-1 text-xs font-semibold text-white/70">Accountant CSV ↓</span>
          </div>

          {/* KPIs */}
          <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
            {[
              { l: "Spend this month", v: money(spend, false) },
              { l: "Cost per km", v: money(perKm) },
              { l: "Being checked", v: String(s.review), hot: true },
            ].map((k) => (
              <div key={k.l} className="rounded-xl bg-night-3 p-3">
                <p className="text-[11px] leading-tight text-white/50 sm:text-xs">{k.l}</p>
                <p className={`mt-1 font-display text-lg font-extrabold tabular-nums tracking-tight sm:text-2xl ${k.hot ? "text-hivis" : ""}`}>{k.v}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 grid gap-3 xl:grid-cols-[1fr_1fr]">
            {/* cost by truck + category split */}
            <div className="rounded-xl bg-night-3 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/45">Cost by truck</p>
              <div className="mt-3 space-y-3">
                {TRUCKS.map((t, i) => (
                  <div key={t.name} className="text-[13px]">
                    <div className="flex justify-between gap-2"><span className="truncate text-white/70">{t.name}<span className="text-white/40"> · {t.driver}</span></span><span className="flex-none font-semibold tabular-nums">{money(s.perTruck[i], false)}</span></div>
                    <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10">
                      <div className={`h-full rounded-full transition-[width,background-color] duration-700 ${hot === i ? "bg-hivis" : "bg-cobalt-500"}`} style={{ width: `${(s.perTruck[i] / max) * 100 * grow}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-[11px] font-semibold uppercase tracking-wider text-white/45">By category</p>
              <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-white/10">
                {CATS.map((c) => <div key={c.c} className={`${c.cls} transition-[width] duration-1000`} style={{ width: `${c.v * grow}%` }} />)}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/55">
                {CATS.map((c) => <span key={c.c} className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${c.cls}`} />{c.c} {c.v}%</span>)}
              </div>
            </div>

            {/* live feed */}
            <div className="rounded-xl bg-night-3 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/45">Just came in</p>
              <div className="mt-3 h-[212px] space-y-2 overflow-hidden">
                {feed.length === 0 && <p className="text-[13px] text-white/40">Waiting for the next receipt…</p>}
                {feed.map((x, i) => (
                  <div key={x.k} className={`flex items-center gap-2.5 rounded-lg bg-white/[0.05] p-2 text-[12.5px] ${i === 0 ? "animate-rise" : ""}`}>
                    <span className={`flex h-7 w-7 flex-none items-center justify-center rounded-md text-ink ${x.review ? "bg-white" : "bg-hivis"}`}>{x.review ? <Icon.Bell className="h-3.5 w-3.5" /> : <Icon.Receipt className="h-3.5 w-3.5" />}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{x.cat} · {x.vendor}</p>
                      <p className="truncate text-white/45">{TRUCKS[x.truck].name} · {x.review ? "with a person for review" : x.where}</p>
                    </div>
                    <span className="font-bold tabular-nums">{money(x.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-night-3 p-4">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-semibold">Q4 IFTA draft</span><span className="font-semibold text-hivis">Ready Jan 15</span>
              </div>
              <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-hivis" style={{ width: `${82 * grow}%` }} /></div>
              <p className="mt-2 text-xs text-white/50">{Math.round(KM * grow).toLocaleString("en-CA")} km logged this month · 1 gap to fix</p>
            </div>
            <div className="rounded-xl bg-night-3 p-4">
              <p className="text-[13px] font-semibold">Coming up</p>
              <div className="mt-2 space-y-1.5">
                {RENEWALS.map((r) => (
                  <div key={r.what} className="flex justify-between text-xs"><span className="text-white/70">{r.what} · {r.truck}</span><span className={`font-semibold ${r.days < 30 ? "text-hivis" : "text-white/60"}`}>{r.days} days</span></div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
