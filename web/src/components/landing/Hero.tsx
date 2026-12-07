"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import HeroDemo from "./HeroDemo";
import { OwnerHeroCard } from "./OwnerLive";
import { Reveal } from "./motion";
import { PHOTOS, photo } from "./photos";

/** One photo per hero story; they cross-fade as the demo tabs change. */
const SHOTS = [
  { id: PHOTOS.heroNight, alt: "A semi truck on the highway at dusk, seen from the cab mirror", pos: "object-[70%_center]" },
  { id: PHOTOS.orangeDusk, alt: "An orange semi truck on a highway at dusk", pos: "object-[60%_center]" },
  { id: PHOTOS.classicRig, alt: "A dark long-nose semi truck parked on an open road", pos: "object-[55%_center]" },
  { id: PHOTOS.blueRig, alt: "A blue semi truck parked in a yard", pos: "object-[60%_center]" },
];

/** The hero demo alternates between the two people who use Haulkit. */
const ROLES = [
  { key: "driver", label: "Driver", sub: "Snaps it from the cab", ms: 15600 }, // three driver stories x 5.2s
  { key: "owner", label: "Owner", sub: "Sees every dollar", ms: 9000 },
] as const;

export default function Hero() {
  const [story, setStory] = useState(0);
  const [role, setRole] = useState(0);
  const [held, setHeld] = useState(false); // stop rotating once someone picks a role or tab
  const onChange = useCallback((i: number) => setStory(i), []);
  const hold = useCallback(() => setHeld(true), []);
  const shot = role === 1 ? 3 : story;

  useEffect(() => {
    if (held) return;
    const t = setTimeout(() => setRole((r) => (r + 1) % ROLES.length), ROLES[role].ms);
    return () => clearTimeout(t);
  }, [role, held]);

  return (
    <section className="relative min-h-[100svh] overflow-hidden bg-night">
      {SHOTS.map((s, i) => (
        <img
          key={s.id}
          src={photo(s.id, 2200)}
          alt={i === shot ? s.alt : ""}
          aria-hidden={i !== shot}
          className={`absolute inset-0 h-full w-full object-cover ${s.pos} transition-[opacity,transform] duration-[1400ms] ease-out ${i === shot ? "scale-100 opacity-100" : "scale-[1.06] opacity-0"}`}
          fetchPriority={i === 0 ? "high" : "low"}
        />
      ))}
      <div className="absolute inset-0 bg-gradient-to-r from-night via-night/85 to-night/10" />
      <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-night to-transparent" />
      <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-night/70 to-transparent" />

      <div className="wrap relative grid items-end gap-12 pb-14 pt-32 lg:min-h-[100svh] lg:grid-cols-[1.3fr_1fr] lg:items-center lg:pb-20 lg:pt-28">
        <div>
          <Reveal><p className="kicker text-hivis">Trucking back office. Built for owner-operators.</p></Reveal>
          <Reveal delay={100}>
            <h1 className="display mt-6 text-[3.3rem] sm:text-7xl xl:text-[5.6rem] 2xl:text-[6.6rem]">
              Your trucking office, in your <span className="mark">pocket.</span>
            </h1>
          </Reveal>
          <Reveal delay={250}>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-white/75 sm:text-[21px] sm:leading-[1.55]">
              Snap a receipt or send a voice note in Punjabi, Hindi or English. Haulkit does your books, drafts your IFTA and texts you before anything expires, with a real person checking the work.
            </p>
          </Reveal>
          <Reveal delay={400}>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link href="/login" className="btn-hivis px-7 py-4 text-lg">Start your free month <span aria-hidden>↗</span></Link>
              <a href="#demo" className="link-arrow text-lg text-white">See it in action <span aria-hidden>↓</span></a>
            </div>
          </Reveal>
          <Reveal delay={550}>
            <p className="mt-7 text-sm text-white/55">First month free · No contract · Your data stays in Canada</p>
            <div className="mt-8 flex flex-wrap gap-2">
              {["ਪੰਜਾਬੀ", "हिन्दी", "English"].map((l) => (
                <span key={l} className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-sm font-semibold text-white/80 backdrop-blur">{l}</span>
              ))}
            </div>
          </Reveal>
        </div>

        <Reveal delay={350} className="w-full max-w-md justify-self-center lg:justify-self-end 2xl:max-w-lg">
          <div role="tablist" aria-label="See Haulkit as" className="mb-5 grid grid-cols-2 gap-1 rounded-2xl border border-white/15 bg-night/60 p-1 backdrop-blur-md">
            {ROLES.map((r, j) => (
              <button
                key={r.key}
                role="tab"
                aria-selected={role === j}
                onClick={() => { setRole(j); setHeld(true); }}
                className={`relative overflow-hidden rounded-xl px-4 py-2.5 text-left transition ${role === j ? "bg-white text-ink" : "text-white hover:bg-white/10"}`}
              >
                <span className="block text-[15px] font-bold leading-tight">{r.label}</span>
                <span className={`block text-xs ${role === j ? "text-ink/60" : "text-white/50"}`}>{r.sub}</span>
                {role === j && !held && <span key={role} className="absolute bottom-0 left-0 h-[3px] w-full origin-left bg-hivis" style={{ animation: `draw ${r.ms}ms linear both` }} />}
              </button>
            ))}
          </div>
          <div className="min-h-[440px]">
            {role === 0 ? (
              <div key="driver" className="animate-[rise_.45s_ease-out_both]"><HeroDemo onChange={onChange} onInteract={hold} /></div>
            ) : (
              <div key="owner" className="animate-[rise_.45s_ease-out_both]"><OwnerHeroCard /></div>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
