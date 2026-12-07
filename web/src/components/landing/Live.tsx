"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui";
import { useInView, useProgress, useSequence, useTween, useTyped } from "./motion";

const money = (n: number) => `$${n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/* ───────── 01 Receipts: a phone that keeps scanning and filing receipts ───────── */

const RECEIPTS = [
  { vendor: "Husky", place: "Lloydminster, AB", cat: "Fuel", amount: 412.6, a: "248.6 L", b: "$19.65", prov: "AB", truck: "Truck 2" },
  { vendor: "Kal Tire", place: "Edmonton, AB", cat: "Tires", amount: 1240, a: "2 steer", b: "$59.05", prov: "AB", truck: "Truck 1" },
  { vendor: "Flying J", place: "Regina, SK", cat: "Fuel", amount: 521.75, a: "318.2 L", b: "$24.85", prov: "SK", truck: "Truck 2" },
  { vendor: "CAT Scale", place: "Moose Jaw, SK", cat: "Scale", amount: 14.5, a: "1 weigh", b: "$0.69", prov: "SK", truck: "Truck 1" },
];
const RECEIPT_STEPS = [1500, 2300, 700, 1700]; // scan, read, tap yes, saved

export function ReceiptsLive() {
  const [ref, inView] = useInView<HTMLDivElement>({ once: false, threshold: 0.35 });
  const [step, cycle] = useSequence(RECEIPT_STEPS, inView);
  const r = RECEIPTS[cycle % RECEIPTS.length];
  const n = cycle + (step === 3 ? 1 : 0); // receipts filed so far
  const saved = Array.from({ length: Math.min(n, 3) }, (_, i) => RECEIPTS[(n - 1 - i) % RECEIPTS.length]);
  const total = useTween(2840.15 + savedTotal(n));

  return (
    <div ref={ref} className="mx-auto w-full max-w-[340px] rotate-[2deg] rounded-[3rem] border-[10px] border-black bg-black shadow-float lg:justify-self-end">
      <div className="relative h-[600px] overflow-hidden rounded-[2.3rem] bg-night-2 text-white">
        <div className="absolute left-1/2 top-2 z-20 h-6 w-24 -translate-x-1/2 rounded-full bg-black" />
        <div className="px-4 pt-11">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/40">December books</p>
              <p className="font-display text-3xl font-extrabold tabular-nums tracking-tight">{money(total)}</p>
            </div>
            <span className="chip bg-white/10 text-white/70">{12 + n} receipts</span>
          </div>

          {/* Active receipt */}
          <div className="relative mt-4 h-[290px] overflow-hidden rounded-2xl bg-night-3">
            {step === 0 ? (
              <div key={`scan${cycle}`} className="absolute inset-0 animate-[rise_.4s_ease-out_both]">
                <div className="absolute left-1/2 top-6 w-[170px] -translate-x-1/2 -rotate-2 rounded-md bg-[#f1eee4] p-3 text-ink shadow-float">
                  <p className="text-center text-[13px] font-black tracking-wide">{r.vendor.toUpperCase()}</p>
                  <p className="text-center text-[9px] text-ink-soft">{r.place.toUpperCase()}</p>
                  {[70, 55, 80, 45, 65].map((w, i) => <div key={i} className="mt-2 h-[4px] rounded bg-ink/20" style={{ width: `${w}%` }} />)}
                  <p className="mt-3 border-t border-dashed border-ink/30 pt-2 font-mono text-[12px] font-bold">TOTAL {money(r.amount)}</p>
                </div>
                <div className="absolute inset-x-5 top-6 h-[3px] animate-[scan_1.4s_ease-in-out_infinite] rounded bg-hivis shadow-[0_0_18px_#EFE33A]" />
                <p className="absolute inset-x-0 bottom-4 text-center text-xs font-semibold text-white/60">Reading receipt…</p>
              </div>
            ) : (
              <div key={`card${cycle}`} className="absolute inset-0 p-4">
                <div className="flex items-center justify-between animate-rise">
                  <span className="chip bg-cobalt-600/30 text-cobalt-200">{r.cat}</span>
                  <span className="text-xs text-white/40">{r.truck}</span>
                </div>
                <p className="display mt-3 animate-rise text-4xl tabular-nums [animation-delay:.1s]">{money(r.amount)}</p>
                <p className="animate-rise text-sm text-white/60 [animation-delay:.2s]">{r.vendor} · {r.place}</p>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center text-xs">
                  {[[r.a, r.cat === "Fuel" ? "Litres" : "Qty"], [r.b, "GST"], [r.prov, "Province"]].map(([v, l], i) => (
                    <div key={l} className="animate-rise" style={{ animationDelay: `${0.35 + i * 0.15}s` }}><p className="font-bold">{v}</p><p className="text-white/40">{l}</p></div>
                  ))}
                </div>
                <div className="mt-4 animate-rise [animation-delay:.85s]">
                  <p className="text-sm font-semibold">ਠੀਕ ਹੈ? / Correct?</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-sm font-bold">
                    <span className={`rounded-full py-2.5 text-center text-ink transition duration-200 ${step >= 2 ? "scale-95 bg-white" : "bg-hivis"}`}>{step >= 2 ? "✓ Yes" : "Yes"}</span>
                    <span className="rounded-full bg-white/10 py-2.5 text-center">Fix</span>
                  </div>
                </div>
                {step === 3 && (
                  <div className="absolute inset-0 flex animate-[rise_.35s_ease-out_both] flex-col items-center justify-center bg-cobalt-600/95">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-hivis text-ink"><Icon.Check className="h-7 w-7" /></span>
                    <p className="mt-3 font-display text-xl font-extrabold">Saved to {r.truck}</p>
                    <p className="text-sm text-cobalt-100">{r.cat} · December books</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Recently saved */}
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-white/40">Just saved</p>
          <div className="mt-2 space-y-2">
            {saved.map((x, i) => (
              <div key={`${x.vendor}${cycle}${i}`} className={`flex items-center gap-3 rounded-xl bg-night-3 p-2.5 ${i === 0 && step === 3 ? "animate-rise" : ""}`}>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-hivis text-ink"><Icon.Receipt className="h-4 w-4" /></span>
                <div className="flex-1 text-[13px]"><p className="font-semibold">{x.cat} · {x.vendor}</p><p className="text-white/40">{x.truck}</p></div>
                <span className="text-[13px] font-bold tabular-nums">{money(x.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function savedTotal(n: number) {
  let t = 0;
  for (let i = 0; i < n; i++) t += RECEIPTS[i % RECEIPTS.length].amount;
  return t;
}

/* ───────── 02 IFTA: kilometres count up, then new trips keep landing ───────── */

const PROVS = [
  { p: "Alberta", km: 18420, coef: -412.1 / 18420 },
  { p: "Saskatchewan", km: 6110, coef: 318.44 / 6110 },
  { p: "Manitoba", km: 2940, coef: 262.9 / 2940 },
  { p: "British Columbia", km: 1385, coef: -41.2 / 1385 },
];
const TRIPS = [
  { label: "Regina → Brandon", prov: 2, km: 380 },
  { label: "Edmonton → Saskatoon", prov: 1, km: 520 },
  { label: "Calgary → Golden", prov: 3, km: 260 },
  { label: "Red Deer → Lloydminster", prov: 0, km: 340 },
];

export function IftaLive() {
  const [ref, inView] = useInView<HTMLDivElement>({ once: false, threshold: 0.35 });
  const intro = useProgress(inView, 1600, 200);
  const [added, setAdded] = useState<number[]>([0, 0, 0, 0]);
  const [trip, setTrip] = useState<number | null>(null);

  useEffect(() => {
    if (!inView || intro < 1) return;
    let i = 0;
    const id = setInterval(() => {
      const t = TRIPS[i % TRIPS.length];
      setTrip(i % TRIPS.length);
      setAdded((a) => a.map((v, k) => (k === t.prov ? v + t.km : v)));
      i++;
    }, 3200);
    return () => clearInterval(id);
  }, [inView, intro]);

  const kms = PROVS.map((x, i) => x.km * intro + added[i]);
  const max = Math.max(...kms, 1);
  const net = useTween(PROVS.reduce((s, x, i) => s + kms[i] * x.coef, 0), 600);
  const totalKm = kms.reduce((a, b) => a + b, 0);

  return (
    <div ref={ref} className="relative mx-4 -mt-40 rounded-[1.75rem] border border-white/10 bg-night/90 p-6 backdrop-blur-xl sm:mx-10 sm:p-8">
      <div className="flex items-center justify-between">
        <p className="font-display text-2xl font-extrabold tracking-tight">Q4 2026 draft</p>
        <span className="chip bg-hivis text-ink">Due Jan 31</span>
      </div>
      <div className="mt-3 h-9">
        {trip !== null && (
          <p key={trip + "-" + added.join()} className="inline-flex animate-rise items-center gap-2 rounded-full bg-cobalt-600/25 px-3 py-1.5 text-xs font-semibold text-cobalt-100">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-hivis" /> Trip logged · {TRIPS[trip].label} · +{TRIPS[trip].km} km
          </p>
        )}
      </div>
      <div className="mt-2 space-y-3 text-[15px]">
        {PROVS.map((x, i) => {
          const hot = trip !== null && TRIPS[trip].prov === i;
          return (
            <div key={x.p} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5">
              <span className="font-semibold">{x.p} <span className="font-normal tabular-nums text-white/40">· {Math.round(kms[i]).toLocaleString()} km</span></span>
              <span className={`text-right font-bold tabular-nums ${x.coef > 0 ? "text-white" : "text-cobalt-300"}`}>{x.coef > 0 ? "+" : "−"}{money(Math.abs(kms[i] * x.coef))}</span>
              <div className="col-span-2 h-1.5 rounded-full bg-white/10">
                <div className={`h-1.5 rounded-full transition-all duration-700 ${hot ? "bg-hivis" : "bg-cobalt-500"}`} style={{ width: `${(kms[i] / max) * 100}%` }} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-6 flex items-end justify-between border-t border-white/10 pt-5">
        <div>
          <span className="text-sm text-white/50">Net tax owing</span>
          <p className="text-xs tabular-nums text-white/35">{Math.round(totalKm).toLocaleString()} km this quarter</p>
        </div>
        <span className="display text-4xl tabular-nums">{money(net)}</span>
      </div>
    </div>
  );
}

/* ───────── 03 Renewals: the reminder conversation plays out ───────── */

const RENEW_STEPS = [900, 1800, 1300, 1000, 3200]; // typing, sms, photo reply, reading, closed

export function RenewalsLive() {
  const [ref, inView] = useInView<HTMLDivElement>({ once: false, threshold: 0.35 });
  const [step] = useSequence(RENEW_STEPS, inView);
  const days = step >= 4 ? 365 : 30;

  return (
    <div ref={ref} className="mx-auto w-full max-w-md">
      <div className="mb-4 flex items-center justify-between rounded-2xl border border-white/10 bg-night/70 px-5 py-4 text-white">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-white/50">Insurance · Truck 1</p>
          <p className="font-semibold">{step >= 4 ? "Renewed to Jan 4, 2028" : "Expires Jan 4, 2027"}</p>
        </div>
        <span className={`rounded-full px-3 py-1.5 text-sm font-bold transition-colors duration-500 ${step >= 4 ? "bg-cobalt-600 text-white" : "bg-hivis text-ink"}`}>{days} days</span>
      </div>
      <div className="min-h-[300px] space-y-3">
        {step === 0 && (
          <div className="flex w-20 animate-rise gap-1.5 rounded-[1.25rem] bg-ink px-5 py-4">
            {[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-white/70" style={{ animationDelay: `${i * 0.15}s` }} />)}
          </div>
        )}
        {step >= 1 && (
          <div className="animate-rise rounded-[1.5rem] rounded-tl-md bg-ink p-5 text-white shadow-float">
            <div className="flex items-center gap-2 text-xs font-semibold text-white/50"><Icon.Bell className="h-4 w-4 text-hivis" /> Haulkit · 8:00 AM</div>
            <p className="mt-2 text-lg font-semibold leading-snug">Insurance for Truck 1 expires in 30 days. Send a photo of the new one.</p>
          </div>
        )}
        {step >= 2 && (
          <div className="ml-auto flex w-fit animate-rise items-center gap-3 rounded-[1.5rem] rounded-tr-md bg-white p-3 pr-5 text-ink shadow-float">
            <div className="flex h-14 w-11 flex-col justify-center gap-1 rounded-md bg-hivis/40 px-1.5">
              {[80, 60, 90, 50].map((w, k) => <span key={k} className="h-[3px] rounded bg-ink/40" style={{ width: `${w}%` }} />)}
            </div>
            <div><p className="font-bold">New pink card</p><p className="text-xs text-ink-soft">Harpreet · photo</p></div>
          </div>
        )}
        {step === 3 && <p className="animate-rise text-sm font-semibold text-white/60">Reading the new dates…</p>}
        {step >= 4 && (
          <div className="animate-rise rounded-[1.5rem] rounded-tl-md bg-cobalt-600 p-5 text-white shadow-float">
            <div className="flex items-center gap-2 text-xs font-semibold text-cobalt-100"><Icon.Check className="h-4 w-4 text-hivis" /> Reminder closed</div>
            <p className="mt-2 text-lg font-semibold leading-snug">Saved to the vault. We'll remind you again next December.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ───────── 04 Vault: ask for a document, it appears ───────── */

const ASKS = [
  { q: "send my cab card", doc: "IRP cab card", sub: "Truck 1 · valid to Mar 31, 2027" },
  { q: "insurance for truck 2", doc: "Insurance pink card", sub: "Truck 2 · valid to Aug 14, 2027" },
  { q: "ਸੀਵੀਆਈਪੀ ਦਿਖਾਓ", doc: "CVIP inspection", sub: "Truck 1 · valid to Feb 18, 2027" },
];
const VAULT_STEPS = [2200, 3000];

export function VaultLive() {
  const [ref, inView] = useInView<HTMLDivElement>({ once: false, threshold: 0.3 });
  const [step, cycle] = useSequence(VAULT_STEPS, inView);
  const a = ASKS[cycle % ASKS.length];
  const typed = useTyped(a.q, inView && step === 0, 16);

  return (
    <div ref={ref} className="w-full max-w-md rounded-[1.75rem] border border-white/15 bg-night/70 p-5 backdrop-blur-xl">
      <div className="flex items-center gap-3 rounded-full bg-white/10 px-4 py-3">
        <Icon.Mic className="h-5 w-5 text-hivis" />
        <span className="flex-1 text-lg">{typed}<span className="ml-0.5 inline-block h-5 w-[2px] translate-y-1 animate-pulse bg-white/70" /></span>
      </div>
      <div className="mt-4 h-[118px]">
        {step === 1 && (
          <div key={cycle} className="flex animate-rise items-center gap-4 rounded-2xl bg-white p-4 text-ink">
            <span className="flex h-14 w-12 flex-none items-center justify-center rounded-lg bg-cobalt-600 text-white"><Icon.Doc className="h-6 w-6" /></span>
            <div className="flex-1">
              <p className="font-bold">{a.doc}</p>
              <p className="text-sm text-ink-soft">{a.sub}</p>
            </div>
            <span className="rounded-full bg-hivis px-3 py-1.5 text-sm font-bold">Show</span>
          </div>
        )}
      </div>
    </div>
  );
}
