"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui";

/** The overlay that floats on the hero photo: a short story per product, switched by tabs. */
const STORIES = [
  {
    key: "receipts",
    tab: "Receipts",
    icon: Icon.Receipt,
    caption: "A fuel slip becomes bookkeeping",
    bubbles: [
      { who: "Gurpreet · Truck 2", side: "left", body: <PhotoBubble /> },
      { who: "Haulkit", side: "right", body: <ReplyCard title="Fuel · $412.60" sub="Husky Lloydminster · 248.6 L · AB" q="Correct? / ਠੀਕ ਹੈ?" /> },
    ],
  },
  {
    key: "voice",
    tab: "Voice",
    icon: Icon.Mic,
    caption: "A Punjabi voice note becomes a trip log",
    bubbles: [
      { who: "Harpreet · Truck 1", side: "left", body: <VoiceBubble text="ਐਡਮੰਟਨ ਤੋਂ ਰਿਜਾਇਨਾ ਤੇ ਵਾਪਸ, 1,560 ਕਿ.ਮੀ." /> },
      { who: "Haulkit", side: "right", body: <ReplyCard title="Trip · 1,560 km" sub="Alberta 560 · Saskatchewan 1,000" q="ਠੀਕ ਹੈ?" /> },
    ],
  },
  {
    key: "renewals",
    tab: "Renewals",
    icon: Icon.Bell,
    caption: "An expiry date becomes a text, on time",
    bubbles: [
      { who: "SMS · 8:00 AM", side: "right", body: <SmsBubble /> },
      { who: "Harpreet", side: "left", body: <PhotoBubble label="New pink card" /> },
    ],
  },
];

export default function HeroDemo({ onChange, onInteract }: { onChange?: (i: number) => void; onInteract?: () => void } = {}) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => { onChange?.(i); }, [i, onChange]);

  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => setI((x) => (x + 1) % STORIES.length), 5200);
    return () => clearTimeout(t);
  }, [i, paused]);

  const s = STORIES[i];
  return (
    <div className="relative">
      <div className="mb-3 flex items-center justify-between text-sm text-white/80">
        <span className="font-medium">{s.caption}</span>
        <button onClick={() => { setPaused(!paused); onInteract?.(); }} className="flex h-8 w-8 items-center justify-center rounded-full border border-white/30 text-white" aria-label={paused ? "Play" : "Pause"}>
          {paused ? <svg viewBox="0 0 24 24" className="ml-0.5 h-3 w-3 fill-current"><path d="M7 4l13 8-13 8z" /></svg> : <svg viewBox="0 0 24 24" className="h-3 w-3 fill-current"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg>}
        </button>
      </div>
      <div key={s.key} className="space-y-3">
        {s.bubbles.map((b, j) => (
          <div key={j} className={`flex animate-rise ${b.side === "right" ? "justify-end" : "justify-start"}`} style={{ animationDelay: `${j * 0.9}s` }}>
            <div className="max-w-[88%]">
              <p className={`mb-1 text-xs font-semibold text-white/70 ${b.side === "right" ? "text-right" : ""}`}>{b.who}</p>
              {b.body}
            </div>
          </div>
        ))}
      </div>
      <div role="tablist" aria-label="Haulkit demos" className="mt-6 grid grid-cols-3 gap-2">
        {STORIES.map((x, j) => (
          <button
            key={x.key}
            role="tab"
            aria-selected={i === j}
            onClick={() => { setI(j); setPaused(true); onInteract?.(); }}
            className={`relative flex items-center justify-center gap-2 overflow-hidden rounded-xl border px-3 py-3 text-sm font-semibold transition ${i === j ? "border-white bg-white text-ink" : "border-white/25 bg-white/5 text-white backdrop-blur hover:bg-white/10"}`}
          >
            <x.icon className="h-4 w-4" /> {x.tab}
            {i === j && !paused && <span key={i} className="absolute bottom-0 left-0 h-[3px] w-full origin-left bg-cobalt-600" style={{ animation: "draw 5.2s linear both" }} />}
          </button>
        ))}
      </div>
    </div>
  );
}

function PhotoBubble({ label = "Fuel slip" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl rounded-tl-md bg-white p-2.5 pr-4 shadow-float">
      <div className="flex h-14 w-11 flex-col justify-center gap-1 rounded-md bg-cream px-1.5">
        {[80, 60, 90, 50, 70].map((w, k) => <span key={k} className="h-[3px] rounded bg-ink/25" style={{ width: `${w}%` }} />)}
      </div>
      <div>
        <p className="text-sm font-bold text-ink">{label}</p>
        <p className="text-xs text-ink-soft">Photo · just now</p>
      </div>
    </div>
  );
}

function VoiceBubble({ text }: { text: string }) {
  return (
    <div className="rounded-2xl rounded-tl-md bg-white p-3 shadow-float">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-cobalt-600 text-white"><svg viewBox="0 0 24 24" className="ml-0.5 h-3.5 w-3.5 fill-current"><path d="M7 4l13 8-13 8z" /></svg></span>
        <div className="flex h-8 items-center gap-[3px]">
          {[6, 14, 22, 12, 28, 18, 10, 24, 16, 8, 20, 12, 26, 14, 6, 18, 10].map((h, k) => <span key={k} className="w-[3px] rounded-full bg-ink/70" style={{ height: h }} />)}
        </div>
        <span className="text-xs font-semibold text-ink-soft">0:06</span>
      </div>
      <p className="mt-2 text-sm text-ink">“{text}”</p>
    </div>
  );
}

function ReplyCard({ title, sub, q }: { title: string; sub: string; q: string }) {
  return (
    <div className="rounded-2xl rounded-tr-md bg-cobalt-600 p-4 text-white shadow-float">
      <p className="font-display text-xl font-extrabold tracking-tight">{title}</p>
      <p className="text-sm text-cobalt-100">{sub}</p>
      <p className="mt-2 text-sm font-semibold">{q}</p>
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm font-bold">
        <span className="rounded-full bg-hivis py-2 text-center text-ink">Yes</span>
        <span className="rounded-full bg-white/15 py-2 text-center">Fix</span>
      </div>
    </div>
  );
}

function SmsBubble() {
  return (
    <div className="rounded-2xl rounded-tr-md bg-hivis p-4 text-ink shadow-float">
      <p className="text-sm font-bold">Haulkit: your insurance expires in 30 days (Jan 4).</p>
      <p className="mt-1 text-sm">Send a photo of the new one to close this reminder.</p>
    </div>
  );
}
