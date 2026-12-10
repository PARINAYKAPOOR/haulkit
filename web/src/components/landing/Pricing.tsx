"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui";
import { Reveal } from "./motion";

/** Prices in CAD per truck. Annual = 10 months' price, billed upfront, no intro month (like vkit). */
export const PLAN_PRICES = {
  owner: { intro: 6, monthly: 29, annual: 290 },
  fleet: { intro: 4, monthly: 25, annual: 250 },
};

type Item = [string, string?];
const PLANS: {
  key: keyof typeof PLAN_PRICES; kicker: string; name: string; blurb: string; cta: string; badge?: string; lead: string; items: Item[];
}[] = [
  {
    key: "owner", kicker: "For owner-operators", name: "Owner-operator.", badge: "Most popular",
    blurb: "1 to 5 trucks. Everything included, checked by a real person.", cta: "Start for $6", lead: "Everything you need",
    items: [
      ["Receipts by photo, voice or text", "Punjabi, Hindi or English"],
      ["Every receipt checked by a person", "Before it reaches your books"],
      ["Owner dashboard", "Cost by truck and per kilometre"],
      ["Quarterly IFTA draft", "Ready two weeks early, checked by a person"],
      ["Document vault and renewal reminders", "60, 30 and 7 days before anything expires"],
      ["Accountant-ready export", "Any month, one tap"],
    ],
  },
  {
    key: "fleet", kicker: "For growing fleets", name: "Fleet.",
    blurb: "6 trucks and up. Same service, lower price per truck.", cta: "Start Fleet for $4", lead: "Everything in Owner-operator, plus",
    items: [
      ["Lower price on every truck", "From your sixth truck on"],
      ["Free logins for every driver", "You pay per truck, not per person"],
      ["Fleet dashboard", "Every truck and driver on one screen"],
      ["Priority support", "A real person, same day"],
    ],
  },
];

export default function Pricing() {
  const [annual, setAnnual] = useState(false);
  const save = PLAN_PRICES.owner.monthly * 12 - PLAN_PRICES.owner.annual;

  return (
    <>
      <Reveal>
        <div className="mt-12 flex flex-col items-center">
          <div role="tablist" aria-label="Billing" className="flex items-center gap-1 rounded-full bg-white p-1.5 shadow-lift">
            <button role="tab" aria-selected={!annual} onClick={() => setAnnual(false)} className={`rounded-full px-6 py-3 text-[15px] font-bold transition ${!annual ? "bg-[#0F1115] text-white" : "text-[#0F1115]/70 hover:text-[#0F1115]"}`}>Monthly</button>
            <button role="tab" aria-selected={annual} onClick={() => setAnnual(true)} className={`flex items-center gap-2.5 rounded-full py-3 pl-5 pr-2 text-[15px] font-bold transition ${annual ? "bg-[#0F1115] text-white" : "text-[#0F1115]/70 hover:text-[#0F1115]"}`}>
              Annual <span className="rounded-full bg-cobalt-600 px-3 py-1 text-[13px] font-bold text-white">Save ${save} a truck</span>
            </button>
          </div>
          <p className="mt-4 text-[15px] text-white/55">{annual ? "Pay once a year, get two months free." : "A small first month. Then a fair price per truck."}</p>
        </div>
      </Reveal>

      <div className="mx-auto mt-14 grid max-w-4xl gap-5 lg:grid-cols-2">
        {PLANS.map((p, i) => {
          const pr = PLAN_PRICES[p.key];
          const featured = !!p.badge;
          return (
            <Reveal key={p.key} delay={i * 120} className={`relative flex flex-col rounded-[2rem] p-8 sm:p-10 ${featured ? "glow-cobalt shadow-lift" : "border border-white/10 bg-night-3"}`}>
              {p.badge && <span className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0F1115] px-4 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-white ring-2 ring-white/90">{p.badge}</span>}
              <p className="text-[13px] font-bold uppercase tracking-[0.12em] text-white/60">{p.kicker}</p>
              <p className="mt-3 font-display text-[2.6rem] font-extrabold leading-none tracking-[-0.04em]">{p.name}</p>
              <p className="mt-3 min-h-[3rem] text-[15px] leading-snug text-white/70">{p.blurb}</p>

              <div className="mt-7 min-h-[6.5rem]">
                <p className="flex items-baseline gap-2">
                  <span className="display text-7xl tabular-nums">${annual ? pr.annual : pr.intro}</span>
                  <span className="text-white/60">/ truck / {annual ? "year" : "first month"}</span>
                </p>
                <p className="mt-2 text-[14px] text-white/65">
                  {annual
                    ? <>${pr.annual} billed yearly per truck. Save ${pr.monthly * 12 - pr.annual} vs monthly.</>
                    : <>Then ${pr.monthly}/truck/month. Cancel anytime.</>}
                </p>
              </div>

              <Link href="/login" className="mt-7 flex items-center justify-between rounded-full bg-[#0F1115] px-6 py-4 text-[17px] font-bold text-white ring-1 ring-white/15 transition hover:bg-black">
                {annual ? `Get ${p.name.replace(".", "")} yearly` : p.cta} <span aria-hidden className="text-xl">↗</span>
              </Link>
              <p className="mt-3 text-[13px] text-white/50">Sign in with your email. No contract, no setup fee.</p>

              <div className="my-7 h-px bg-white/10" />
              <p className="text-[14px] font-semibold text-white/60">{p.lead}</p>
              <ul className="mt-4 flex-1 space-y-3.5">
                {p.items.map(([t, sub]) => (
                  <li key={t} className="flex gap-3 text-[15px]">
                    <Icon.Check className={`mt-0.5 h-5 w-5 flex-none ${featured ? "text-hivis" : "text-cobalt-300"}`} />
                    <span><span className="font-semibold text-white/90">{t}</span>{sub && <span className="block text-[13px] text-white/50">{sub}</span>}</span>
                  </li>
                ))}
              </ul>
            </Reveal>
          );
        })}
      </div>
    </>
  );
}
