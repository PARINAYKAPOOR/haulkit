"use client";

import { useEffect, useState } from "react";
import { useInView, useTween, useTyped } from "./motion";
import { Icon } from "@/components/ui";

/* ───────── Speaks your language ───────── */

const CONVO = {
  en: { name: "English", driver: "Fuel at Flying J Regina, 412 bucks, truck 2", reply: "Fuel · $412.00 · Flying J, Regina SK · Truck 2. Correct?", yes: "Yes", fix: "Fix" },
  pa: { name: "ਪੰਜਾਬੀ", driver: "ਫਲਾਇੰਗ ਜੇ ਰਿਜਾਇਨਾ ਤੋਂ ਤੇਲ, 412 ਡਾਲਰ, ਟਰੱਕ 2", reply: "ਤੇਲ · $412.00 · Flying J, Regina SK · ਟਰੱਕ 2। ਠੀਕ ਹੈ?", yes: "ਹਾਂ", fix: "ਠੀਕ ਕਰੋ" },
  hi: { name: "हिन्दी", driver: "फ़्लाइंग जे रेजाइना से डीज़ल, 412 डॉलर, ट्रक 2", reply: "डीज़ल · $412.00 · Flying J, Regina SK · ट्रक 2। सही है?", yes: "हाँ", fix: "बदलें" },
};

export function LanguageDemo() {
  const [l, setL] = useState<keyof typeof CONVO>("pa");
  const [auto, setAuto] = useState(true);
  const [ref, inView] = useInView<HTMLDivElement>({ once: false, threshold: 0.4 });
  const c = CONVO[l];
  const typed = useTyped(c.driver, inView, 30);
  const done = typed.length === c.driver.length;

  // Cycle languages on its own until someone picks one
  useEffect(() => {
    if (!auto || !inView || !done) return;
    const order = ["pa", "hi", "en"] as const;
    const t = setTimeout(() => setL(order[(order.indexOf(l) + 1) % 3]), 3200);
    return () => clearTimeout(t);
  }, [auto, inView, done, l]);

  return (
    <div ref={ref} className="rounded-[2rem] border border-white/10 bg-night-3 p-5 sm:p-8">
      <div role="tablist" className="grid grid-cols-3 gap-1 rounded-full bg-white/5 p-1">
        {(Object.keys(CONVO) as (keyof typeof CONVO)[]).map((k) => (
          <button key={k} role="tab" aria-selected={l === k} onClick={() => { setL(k); setAuto(false); }} className={`rounded-full py-2.5 text-sm font-bold transition sm:text-base ${l === k ? "bg-hivis text-ink" : "text-white/60 hover:text-white"}`}>
            {CONVO[k].name}
          </button>
        ))}
      </div>
      <div key={l} className="mt-6 space-y-3">
        <div className="flex animate-rise justify-start">
          <div className="max-w-[85%] rounded-2xl rounded-tl-md bg-white/10 p-4">
            <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-white/50"><Icon.Mic className="h-3.5 w-3.5" /> Voice note · 0:04</p>
            <p className="min-h-[3.5rem] text-lg text-white">“{typed}{!done && <span className="ml-0.5 inline-block h-5 w-[2px] translate-y-1 animate-pulse bg-white/70" />}”</p>
          </div>
        </div>
        <div className={`flex justify-end transition-all duration-500 ${done ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}>
          <div className="max-w-[85%] rounded-2xl rounded-tr-md bg-cobalt-600 p-4 text-white">
            <p className="mb-1 text-xs font-semibold text-cobalt-100">Haulkit</p>
            <p className="text-lg font-semibold">{c.reply}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm font-bold">
              <span className="rounded-full bg-hivis py-2 text-center text-ink">{c.yes}</span>
              <span className="rounded-full bg-white/15 py-2 text-center">{c.fix}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────── Time-back calculator ───────── */

const SAVED_SHARE = 0.8; // assumption: Haulkit takes ~80% of paperwork time off your plate
const PRICE = 29; // per truck, 1-5 trucks
const FLEET_PRICE = 25; // per truck, 6+ trucks
const FLEET_MIN = 6;

function Slider({ label, value, set, min, max, step = 1, fmt }: { label: string; value: number; set: (n: number) => void; min: number; max: number; step?: number; fmt: (n: number) => string }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between">
        <span className="font-semibold text-white/85">{label}</span>
        <span className="font-display text-2xl font-extrabold tracking-tight">{fmt(value)}</span>
      </span>
      <input type="range" className="range mt-3 w-full" min={min} max={max} step={step} value={value}
        style={{ ["--v" as string]: `${((value - min) / (max - min)) * 100}%` }}
        onChange={(e) => set(Number(e.target.value))} />
    </label>
  );
}

export function SavingsCalc() {
  const [trucks, setTrucks] = useState(2);
  const [hours, setHours] = useState(6);
  const [rate, setRate] = useState(45);

  const hoursBack = Math.round(hours * 4.33 * SAVED_SHARE);
  const worth = hoursBack * rate;
  const cost = trucks * (trucks >= FLEET_MIN ? FLEET_PRICE : PRICE);
  const net = worth - cost;
  // Numbers roll to their new value as the sliders move
  const hb = Math.round(useTween(hoursBack, 450));
  const w = Math.round(useTween(worth, 450));
  const c = Math.round(useTween(cost, 450));
  const nt = Math.round(useTween(net, 450));

  return (
    <div className="grid overflow-hidden rounded-[2rem] border border-white/10 bg-night/50 backdrop-blur lg:grid-cols-[1.1fr_1fr]">
      <div className="space-y-8 p-7 sm:p-10">
        <Slider label="Trucks" value={trucks} set={setTrucks} min={1} max={10} fmt={(n) => `${n}`} />
        <Slider label="Hours a week on paperwork" value={hours} set={setHours} min={1} max={15} fmt={(n) => `${n} h`} />
        <Slider label="What your hour is worth" value={rate} set={setRate} min={20} max={120} step={5} fmt={(n) => `$${n}`} />
        <p className="text-sm text-white/45">Estimate. Assumes Haulkit takes about {Math.round(SAVED_SHARE * 100)}% of the paperwork off your plate, at ${PRICE} a truck (${FLEET_PRICE} for {FLEET_MIN}+ trucks).</p>
      </div>
      <div className="glow-cobalt flex flex-col justify-between gap-8 p-7 text-white sm:p-10">
        <div>
          <p className="eyebrow text-cobalt-100">You get back</p>
          <p className="display mt-2 text-7xl sm:text-8xl">{hb}<span className="text-4xl"> h</span></p>
          <p className="mt-1 text-lg text-cobalt-100">a month. That's {Math.round(hoursBack / 8)} working days.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white/10 p-4"><p className="text-sm text-cobalt-100">Worth</p><p className="font-display text-3xl font-extrabold">${w.toLocaleString()}</p></div>
          <div className="rounded-2xl bg-white/10 p-4"><p className="text-sm text-cobalt-100">Haulkit</p><p className="font-display text-3xl font-extrabold">${c.toLocaleString()}</p></div>
        </div>
        <div className={`rounded-2xl p-5 ${net > 0 ? "bg-hivis text-ink" : "bg-white/10"}`}>
          {net > 0 ? (
            <p className="text-lg font-semibold">About <span className="font-display text-3xl font-extrabold">${nt.toLocaleString()}</span> a month ahead, before you count late penalties avoided.</p>
          ) : (
            <p className="text-lg font-semibold">At these numbers the time saved about covers the cost. Try your first month for $6 and see.</p>
          )}
        </div>
      </div>
    </div>
  );
}
