"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, MARK_PATH, Wordmark } from "@/components/ui";

/**
 * Product demo "video": a scripted motion-graphics sequence drawn in code.
 * Every frame is a pure function of the playhead, so it can be scrubbed like a real video.
 * Authored on a 1280x720 stage and scaled to fit the frame.
 */

type Lang = "en" | "pa" | "hi";
type Scene = { key: string; label: string; dur: number; cap: Record<Lang, string>; draw: (p: number, t: number) => JSX.Element };

const W = 1280, H = 720;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const seg = (p: number, a: number, b: number) => ease((p - a) / (b - a));
const raw = (p: number, a: number, b: number) => clamp((p - a) / (b - a));

const SCENES: Scene[] = [
  {
    key: "intro", label: "Intro", dur: 4,
    cap: { en: "This is Haulkit, the back office for owner-operators.", pa: "ਇਹ ਹੈ Haulkit, ਓਨਰ-ਆਪਰੇਟਰਾਂ ਲਈ ਬੈਕ ਆਫ਼ਿਸ।", hi: "यह है Haulkit, ओनर-ऑपरेटर्स के लिए बैक ऑफ़िस।" },
    draw: (p) => (
      <Bg className="gridlines bg-cobalt-600">
        <div className="flex h-full flex-col items-center justify-center text-white">
          <svg viewBox="0 0 512 512" style={{ width: 190, height: 190, transform: `scale(${0.3 + 0.7 * seg(p, 0, 0.25)}) rotate(${(1 - seg(p, 0, 0.3)) * -25}deg)`, opacity: seg(p, 0, 0.1) }}>
            <rect width="512" height="512" rx="120" fill="#fff" />
            <path d={MARK_PATH} fill="#0A4BF0" />
            <rect x="380" y="360" width="56" height="56" rx="12" fill="#EFE33A" style={{ transformOrigin: "408px 388px", transform: `scale(${seg(p, 0.22, 0.34)})` }} />
          </svg>
          <div style={{ opacity: seg(p, 0.25, 0.45), transform: `translateY(${(1 - seg(p, 0.25, 0.45)) * 30}px)` }} className="mt-8">
            <Wordmark light className="text-[110px]" />
          </div>
          <p style={{ opacity: seg(p, 0.45, 0.65) }} className="mt-6 text-[30px] font-medium text-cobalt-100">Your trucking office, in your pocket.</p>
        </div>
      </Bg>
    ),
  },
  {
    key: "problem", label: "The shoebox", dur: 5,
    cap: { en: "Receipts everywhere. IFTA due. Sunday night, again.", pa: "ਹਰ ਪਾਸੇ ਰਸੀਦਾਂ। IFTA ਸਿਰ 'ਤੇ। ਫਿਰ ਐਤਵਾਰ ਦੀ ਰਾਤ।", hi: "हर जगह रसीदें। IFTA सिर पर। फिर रविवार की रात।" },
    draw: (p) => (
      <Bg className="bg-[#15171C]">
        <div className="absolute left-[90px] top-[150px]">
          <p className="font-display text-[110px] font-extrabold leading-[0.9] tracking-[-0.055em] text-white" style={{ opacity: seg(p, 0, 0.15) }}>Sunday<br />night.</p>
          <p className="font-display text-[110px] font-extrabold leading-[0.9] tracking-[-0.055em] text-hivis" style={{ opacity: seg(p, 0.25, 0.4) }}>Again.</p>
        </div>
        {RECEIPTS.map((r, i) => {
          const k = seg(p, 0.04 + i * 0.045, 0.34 + i * 0.045);
          return (
            <div key={i} className="absolute rounded-lg bg-white p-4 shadow-card" style={{ left: r.x, top: r.y, width: 150, opacity: k, transform: `translate(${(1 - k) * 400}px, ${(1 - k) * -200}px) rotate(${r.r + (1 - k) * 40}deg)` }}>
              <p className="text-[13px] font-bold text-ink">{r.v}</p>
              {[80, 60, 90, 45].map((w, j) => <div key={j} className="mt-2 h-[5px] rounded bg-ink/15" style={{ width: `${w}%` }} />)}
              <p className="mt-3 text-right text-[16px] font-bold text-ink">{r.a}</p>
            </div>
          );
        })}
        <div className="absolute bottom-[110px] left-[90px] flex gap-4">
          {["47 receipts", "3 provinces", "IFTA due in 12 days"].map((x, i) => (
            <span key={x} className={`rounded-full px-6 py-3 text-[22px] font-bold ${i === 2 ? "bg-hivis text-ink" : "bg-white/10 text-white"}`} style={{ opacity: seg(p, 0.55 + i * 0.08, 0.7 + i * 0.08), transform: `translateY(${(1 - seg(p, 0.55 + i * 0.08, 0.7 + i * 0.08)) * 20}px)` }}>{x}</span>
          ))}
        </div>
      </Bg>
    ),
  },
  {
    key: "snap", label: "Snap a receipt", dur: 7,
    cap: { en: "Snap the fuel slip. Haulkit reads it and asks: correct?", pa: "ਫਿਊਲ ਸਲਿੱਪ ਦੀ ਫੋਟੋ ਖਿੱਚੋ। Haulkit ਪੜ੍ਹ ਕੇ ਪੁੱਛਦਾ ਹੈ: ਠੀਕ ਹੈ?", hi: "फ़्यूल स्लिप की फ़ोटो लें। Haulkit पढ़कर पूछता है: सही है?" },
    draw: (p) => {
      const flash = p > 0.16 && p < 0.26 ? 1 - Math.abs(p - 0.19) / 0.07 : 0;
      const result = p > 0.5;
      const yes = p > 0.84;
      return (
        <Bg className="gridlines bg-cobalt-600">
          <Headline p={p} a="Snap it." b="Sorted." light />
          <Phone x={760} dark={!result}>
            {!result ? (
              <div className="relative h-full bg-[#1b1d26]">
                <div className="absolute left-1/2 top-[90px] w-[210px] -translate-x-1/2 rotate-[-3deg] rounded-md bg-[#f4f1e8] p-4 shadow-float">
                  <p className="text-center text-[15px] font-black tracking-wide text-ink">HUSKY</p>
                  <p className="text-center text-[10px] text-ink-soft">LLOYDMINSTER AB</p>
                  {["DIESEL 248.6 L", "@ 1.581 /L", "SUBTOTAL 392.95", "GST 19.65"].map((l) => <p key={l} className="mt-2 font-mono text-[11px] text-ink">{l}</p>)}
                  <p className="mt-3 border-t border-dashed border-ink/30 pt-2 font-mono text-[14px] font-bold text-ink">TOTAL $412.60</p>
                </div>
                {p > 0.25 && <div className="absolute left-[30px] right-[30px] h-[3px] bg-hivis shadow-[0_0_20px_#EFE33A]" style={{ top: 90 + raw(p, 0.25, 0.48) * 300 }} />}
                <div className="absolute inset-x-0 bottom-[28px] flex justify-center">
                  <span className="flex h-[68px] w-[68px] items-center justify-center rounded-full border-4 border-white" style={{ transform: `scale(${p > 0.14 && p < 0.2 ? 0.88 : 1})` }}><span className="h-[52px] w-[52px] rounded-full bg-white" /></span>
                </div>
                <p className="absolute inset-x-0 top-[50px] text-center text-[13px] font-semibold text-white/70">{p > 0.25 ? "Reading…" : "Fuel slip"}</p>
                <div className="absolute inset-0 bg-white" style={{ opacity: clamp(flash) }} />
              </div>
            ) : (
              <div className="h-full bg-cream px-4 pt-12">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Truck 2 · Today</p>
                <div className="mt-3 rounded-2xl bg-white p-4 text-ink shadow-card">
                  <Pop p={p} at={0.54}><span className="chip bg-cobalt-50 text-cobalt-700">Fuel · Husky Lloydminster</span></Pop>
                  <Pop p={p} at={0.6}><p className="mt-3 font-display text-[42px] font-extrabold tracking-tight">$412.60</p></Pop>
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center text-[12px]">
                    <Pop p={p} at={0.66}><p className="font-bold">248.6 L</p><p className="text-ink-faint">Litres</p></Pop>
                    <Pop p={p} at={0.7}><p className="font-bold">$19.65</p><p className="text-ink-faint">GST</p></Pop>
                    <Pop p={p} at={0.74}><p className="font-bold">AB</p><p className="text-ink-faint">Province</p></Pop>
                  </div>
                  <Pop p={p} at={0.78}>
                    <p className="mt-4 text-[14px] font-semibold">Correct? / ਠੀਕ ਹੈ?</p>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-[14px] font-bold">
                      <span className="rounded-full py-2.5 text-center text-white transition" style={{ background: yes ? "#0B0D17" : "#0A4BF0", transform: `scale(${p > 0.84 && p < 0.88 ? 0.92 : 1})` }}>Yes</span>
                      <span className="rounded-full bg-mist py-2.5 text-center">Fix</span>
                    </div>
                  </Pop>
                </div>
                {p > 0.88 && (
                  <div className="mt-4 flex items-center gap-2 rounded-2xl bg-ink px-4 py-3 text-[14px] font-semibold text-white" style={{ opacity: seg(p, 0.88, 0.94) }}>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-hivis text-ink"><Icon.Check className="h-3.5 w-3.5" /></span> Saved to Truck 2 · October books
                  </div>
                )}
              </div>
            )}
          </Phone>
          <Tap x={760 + 165} y={result ? 528 : 640} show={(p > 0.12 && p < 0.2) || (p > 0.82 && p < 0.88)} />
        </Bg>
      );
    },
  },
  {
    key: "voice", label: "Voice in Punjabi", dur: 6,
    cap: { en: "Or just say it. Punjabi, Hindi or English.", pa: "ਜਾਂ ਬੱਸ ਬੋਲ ਦਿਓ। ਪੰਜਾਬੀ, ਹਿੰਦੀ ਜਾਂ ਅੰਗਰੇਜ਼ੀ।", hi: "या बस बोल दीजिए। पंजाबी, हिंदी या अंग्रेज़ी।" },
    draw: (p, t) => {
      const said = "ਐਡਮੰਟਨ ਤੋਂ ਰਿਜਾਇਨਾ ਤੇ ਵਾਪਸ, 1,560 ਕਿ.ਮੀ.";
      const typed = said.slice(0, Math.floor(raw(p, 0.18, 0.48) * said.length));
      return (
        <Bg className="bg-ink-night">
          <Headline p={p} a="Say it in" b="Punjabi." light />
          <Phone x={760}>
            <div className="h-full bg-cream px-4 pt-12 text-ink">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Harpreet · Truck 1</p>
              <div className="mt-3 rounded-2xl rounded-tl-md bg-white p-4 shadow-card" style={{ opacity: seg(p, 0, 0.1) }}>
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-cobalt-600 text-white"><Icon.Mic className="h-5 w-5" /></span>
                  <div className="flex h-9 flex-1 items-center gap-[3px]">
                    {Array.from({ length: 26 }).map((_, k) => {
                      const live = p < 0.48;
                      const h = live ? 6 + Math.abs(Math.sin(t * 9 + k * 0.7)) * 26 : [8, 14, 22, 12, 28, 18, 10, 24][k % 8];
                      return <span key={k} className="w-[3px] rounded-full bg-ink/70" style={{ height: h }} />;
                    })}
                  </div>
                  <span className="text-[12px] font-semibold text-ink-soft">0:0{Math.min(6, Math.floor(raw(p, 0, 0.48) * 6))}</span>
                </div>
                {typed && <p className="mt-3 text-[15px] leading-snug">“{typed}”</p>}
              </div>
              {p > 0.52 && (
                <div className="mt-3 rounded-2xl rounded-tr-md bg-cobalt-600 p-4 text-white shadow-card" style={{ opacity: seg(p, 0.52, 0.6), transform: `translateY(${(1 - seg(p, 0.52, 0.62)) * 20}px)` }}>
                  <p className="font-display text-[26px] font-extrabold tracking-tight">Trip · 1,560 km</p>
                  {[["Alberta", 560], ["Saskatchewan", 1000]].map(([n, km]) => (
                    <div key={n} className="mt-3">
                      <div className="flex justify-between text-[12px] font-semibold"><span>{n}</span><span>{Math.round((km as number) * seg(p, 0.62, 0.85))} km</span></div>
                      <div className="mt-1 h-2 rounded-full bg-white/20"><div className="h-2 rounded-full bg-hivis" style={{ width: `${((km as number) / 1000) * 100 * seg(p, 0.62, 0.85)}%` }} /></div>
                    </div>
                  ))}
                  <p className="mt-3 text-[13px] font-semibold" style={{ opacity: seg(p, 0.85, 0.92) }}>ਠੀਕ ਹੈ? · Yes / Fix</p>
                </div>
              )}
            </div>
          </Phone>
        </Bg>
      );
    },
  },
  {
    key: "dashboard", label: "Owner dashboard", dur: 6,
    cap: { en: "Every receipt lands on your dashboard, sorted by truck.", pa: "ਹਰ ਰਸੀਦ ਤੁਹਾਡੇ ਡੈਸ਼ਬੋਰਡ 'ਤੇ, ਟਰੱਕ ਮੁਤਾਬਕ।", hi: "हर रसीद आपके डैशबोर्ड पर, ट्रक के हिसाब से।" },
    draw: (p) => {
      const grow = seg(p, 0.12, 0.4);
      const landed = seg(p, 0.42, 0.52); // the Husky fuel slip from the snap scene arrives
      const approved = p > 0.8;
      const trucks = [
        { n: "Truck 1", d: "Harpreet", v: 4120.4 },
        { n: "Truck 2", d: "Gurpreet", v: 3486.25 + 412.6 * landed },
        { n: "Truck 3", d: "Jaspal", v: 1980.1 },
      ];
      const spend = trucks.reduce((a, x) => a + x.v, 0) * grow;
      const max = 4120.4;
      const money = (n: number) => `$${Math.round(n).toLocaleString("en-CA")}`;
      return (
        <Bg className="glow-night">
          <Headline p={p} a="Every" b="dollar." light />
          <div className="absolute left-[560px] top-[70px] w-[650px] overflow-hidden rounded-[26px] border border-white/10 bg-[#15171C] text-white shadow-float" style={{ opacity: seg(p, 0, 0.12), transform: `translateY(${(1 - seg(p, 0, 0.15)) * 30}px)` }}>
            <div className="flex items-center gap-2 border-b border-white/10 bg-[#1C1F26] px-5 py-3.5">
              {[0, 1, 2].map((i) => <span key={i} className="h-3 w-3 rounded-full bg-white/20" />)}
              <span className="ml-3 text-[14px] font-semibold text-white/50">Owner dashboard · December</span>
              <span className="ml-auto flex items-center gap-2 text-[14px] font-semibold text-hivis"><span className="h-2 w-2 rounded-full bg-hivis" />Live</span>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-3 gap-3">
                {[
                  { l: "Spend this month", v: money(spend) },
                  { l: "Cost per km", v: `$${(spend / 9840).toFixed(2)}` },
                  { l: "Needs your OK", v: approved ? "0" : "1", hot: !approved },
                ].map((k) => (
                  <div key={k.l} className="rounded-2xl bg-[#1C1F26] p-4">
                    <p className="text-[14px] text-white/50">{k.l}</p>
                    <p className={`mt-1 font-display text-[34px] font-extrabold tabular-nums tracking-tight ${k.hot ? "text-hivis" : ""}`}>{k.v}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 rounded-2xl bg-[#1C1F26] p-5">
                <p className="text-[13px] font-semibold uppercase tracking-wider text-white/45">Cost by truck</p>
                {trucks.map((x, i) => (
                  <div key={x.n} className="mt-3">
                    <div className="flex justify-between text-[16px]"><span className="text-white/75">{x.n} <span className="text-white/40">· {x.d}</span></span><span className="font-semibold tabular-nums">{money(x.v * grow)}</span></div>
                    <div className="mt-1.5 h-3 rounded-full bg-white/10"><div className={`h-3 rounded-full ${i === 1 && p > 0.42 && p < 0.7 ? "bg-hivis" : "bg-cobalt-500"}`} style={{ width: `${(x.v / max) * 100 * grow}%` }} /></div>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-[15px]">
                <div className="flex items-center gap-3 rounded-2xl bg-white/[0.06] p-3.5" style={{ opacity: landed, transform: `translateY(${(1 - landed) * -20}px)` }}>
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-hivis text-ink"><Icon.Receipt className="h-5 w-5" /></span>
                  <div className="min-w-0"><p className="truncate font-semibold">Fuel · Husky · $412.60</p><p className="text-[13px] text-white/45">Truck 2 · just now</p></div>
                </div>
                <div className="flex items-center gap-3 rounded-2xl bg-white/[0.06] p-3.5" style={{ opacity: seg(p, 0.55, 0.65) }}>
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold">Tires · Kal Tire · $1,240</p><p className="text-[13px] text-white/45">Truck 1 · {approved ? "approved" : "needs your OK"}</p></div>
                  <span className={`rounded-full px-4 py-2 text-[14px] font-bold ${approved ? "bg-white/10 text-white" : "bg-hivis text-ink"}`} style={{ transform: `scale(${p > 0.76 && p < 0.8 ? 0.9 : 1})` }}>{approved ? "✓ Done" : "Approve"}</span>
                </div>
              </div>
            </div>
          </div>
          <Tap x={1150} y={598} show={p > 0.74 && p < 0.8} />
        </Bg>
      );
    },
  },
  {
    key: "ifta", label: "IFTA draft", dur: 6,
    cap: { en: "Your IFTA draft, by province, checked by a person.", pa: "ਤੁਹਾਡਾ IFTA ਡਰਾਫਟ, ਸੂਬੇ ਮੁਤਾਬਕ, ਇਨਸਾਨ ਵੱਲੋਂ ਚੈੱਕ ਕੀਤਾ।", hi: "आपका IFTA ड्राफ़्ट, प्रांत के हिसाब से, इंसान द्वारा जाँचा गया।" },
    draw: (p) => (
      <Bg className="glow-navy">
        <Headline p={p} a="IFTA?" b="Drafted." light />
        <div className="absolute left-[640px] top-[110px] w-[560px] rounded-[28px] bg-white p-8 text-ink shadow-card" style={{ opacity: seg(p, 0, 0.12), transform: `translateY(${(1 - seg(p, 0, 0.15)) * 30}px)` }}>
          <div className="flex items-center justify-between">
            <p className="font-display text-[30px] font-extrabold tracking-tight">Q4 2026 draft</p>
            <span className="rounded-full bg-hivis px-3 py-1 text-[13px] font-bold">Due Jan 31</span>
          </div>
          <div className="mt-5 divide-y divide-line text-[17px]">
            {[["Alberta", "18,420 km", "−$412.10"], ["Saskatchewan", "6,110 km", "+$318.44"], ["Manitoba", "2,940 km", "+$262.90"], ["British Columbia", "1,385 km", "−$41.20"]].map((r, i) => (
              <div key={r[0]} className="flex justify-between py-3" style={{ opacity: seg(p, 0.1 + i * 0.08, 0.22 + i * 0.08), transform: `translateX(${(1 - seg(p, 0.1 + i * 0.08, 0.22 + i * 0.08)) * 30}px)` }}>
                <span className="w-[200px] font-semibold">{r[0]}</span><span className="tabular-nums text-ink-soft">{r[1]}</span><span className={`w-[110px] text-right font-bold tabular-nums ${r[2].startsWith("+") ? "" : "text-cobalt-600"}`}>{r[2]}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-2xl bg-mist p-5">
            <span className="text-[16px] text-ink-soft">Net tax owing</span>
            <span className="font-display text-[44px] font-extrabold tabular-nums tracking-tight">${(128.04 * seg(p, 0.45, 0.8)).toFixed(2)}</span>
          </div>
        </div>
        <div className="absolute left-[1010px] top-[540px] rounded-2xl border-4 border-cobalt-600 bg-white px-5 py-3 text-[18px] font-black uppercase tracking-wide text-cobalt-600" style={{ opacity: seg(p, 0.82, 0.88), transform: `rotate(-8deg) scale(${1.6 - 0.6 * seg(p, 0.82, 0.9)})` }}>
          ✓ Checked by a person
        </div>
      </Bg>
    ),
  },
  {
    key: "renewals", label: "Renewal texts", dur: 5,
    cap: { en: "A text before anything expires. Reply with the new one.", pa: "ਕੁਝ ਵੀ ਖਤਮ ਹੋਣ ਤੋਂ ਪਹਿਲਾਂ ਮੈਸੇਜ। ਨਵਾਂ ਭੇਜੋ, ਬੱਸ।", hi: "कुछ भी ख़त्म होने से पहले मैसेज। नया भेजिए, बस।" },
    draw: (p) => (
      <Bg className="bg-hivis">
        <Headline p={p} a="Renewals?" b="Handled." />
        <Phone x={760} dark>
          <div className="relative h-full bg-gradient-to-b from-[#1d2b5c] to-[#0b0d17] px-3 pt-16 text-white">
            <p className="text-center text-[64px] font-light leading-none tracking-tight">8:00</p>
            <p className="text-center text-[14px] text-white/70">Monday, December 5</p>
            <Notif p={p} at={0.12} title="Haulkit" body="Insurance for Truck 1 expires in 30 days (Jan 4). Send a photo of the new one to close this." />
            {p > 0.55 && <Notif p={p} at={0.55} title="Haulkit" body="Got it. New insurance saved to the vault ✓ Reminder closed." accent />}
          </div>
        </Phone>
      </Bg>
    ),
  },
  {
    key: "outro", label: "Start free", dur: 4,
    cap: { en: "Set up in five minutes. Your first month is free.", pa: "ਪੰਜ ਮਿੰਟਾਂ ਵਿੱਚ ਸ਼ੁਰੂ। ਪਹਿਲਾ ਮਹੀਨਾ ਮੁਫ਼ਤ।", hi: "पाँच मिनट में शुरू। पहला महीना मुफ़्त।" },
    draw: (p) => (
      <Bg className="gridlines bg-cobalt-600">
        <div className="flex h-full flex-col items-center justify-center text-center text-white">
          <p className="font-display text-[120px] font-extrabold leading-[0.9] tracking-[-0.055em]" style={{ opacity: seg(p, 0, 0.2), transform: `scale(${0.9 + 0.1 * seg(p, 0, 0.25)})` }}>You drive.<br />We do the <span className="text-hivis">paperwork.</span></p>
          <span className="mt-12 rounded-full bg-hivis px-10 py-5 text-[26px] font-bold text-ink" style={{ opacity: seg(p, 0.3, 0.45) }}>Start free month ↗</span>
          <div className="mt-10 flex items-center gap-3" style={{ opacity: seg(p, 0.45, 0.6) }}>
            <svg viewBox="0 0 512 512" style={{ width: 48, height: 48 }}><rect width="512" height="512" rx="120" fill="#fff" /><path d={MARK_PATH} fill="#0A4BF0" /><rect x="380" y="360" width="56" height="56" rx="12" fill="#EFE33A" /></svg>
            <Wordmark light className="text-[44px]" />
          </div>
        </div>
      </Bg>
    ),
  },
];

const RECEIPTS = [
  { x: 640, y: 70, r: -12, v: "Petro-Canada", a: "$388.20" },
  { x: 820, y: 120, r: 8, v: "Kal Tire", a: "$1,240.00" },
  { x: 1010, y: 60, r: -4, v: "Husky", a: "$412.60" },
  { x: 700, y: 300, r: 14, v: "Scale ticket", a: "$12.00" },
  { x: 900, y: 330, r: -9, v: "Flying J", a: "$521.75" },
  { x: 1070, y: 280, r: 6, v: "Truck wash", a: "$85.00" },
];

const TOTAL = SCENES.reduce((a, s) => a + s.dur, 0);
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function DemoVideo() {
  const [t, setT] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const [scale, setScale] = useState(1);
  const frameRef = useRef<HTMLDivElement>(null);
  const ended = t >= TOTAL;
  const playing = inView && !userPaused && !ended;

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / W));
    ro.observe(el);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) setUserPaused(true);
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.45 });
    io.observe(el);
    return () => { ro.disconnect(); io.disconnect(); };
  }, []);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setT((x) => Math.min(TOTAL, x + dt));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // Which scene is under the playhead
  let acc = 0, idx = 0;
  for (let i = 0; i < SCENES.length; i++) {
    if (t < acc + SCENES[i].dur || i === SCENES.length - 1) { idx = i; break; }
    acc += SCENES[i].dur;
  }
  const scene = SCENES[idx];
  const p = clamp((t - acc) / scene.dur);

  const seek = (x: number) => { setT(clamp(x, 0, TOTAL - 0.01)); };
  const toggle = () => {
    if (ended) { setT(0); setUserPaused(false); return; }
    setUserPaused(playing);
  };
  const nextLang = () => setLang((l) => (l === "en" ? "pa" : l === "pa" ? "hi" : "en"));

  return (
    <div>
      <div ref={frameRef} className="group relative aspect-video w-full overflow-hidden rounded-[1.25rem] bg-ink-night shadow-float sm:rounded-[2rem]" onClick={toggle} role="button" aria-label={playing ? "Pause demo" : "Play demo"}>
        <div className="absolute left-0 top-0 origin-top-left" style={{ width: W, height: H, transform: `scale(${scale})` }}>
          {scene.draw(p, t)}
        </div>

        {/* Captions */}
        <div className="pointer-events-none absolute inset-x-0 bottom-20 hidden justify-center px-4 sm:flex">
          <p key={scene.key + lang} className="max-w-[90%] animate-rise rounded-lg bg-ink/80 px-3 py-1.5 text-center text-[11px] font-semibold text-white backdrop-blur sm:px-4 sm:py-2 sm:text-lg">{scene.cap[lang]}</p>
        </div>

        {/* Controls */}
        <div className="absolute bottom-5 right-5 hidden items-center gap-2 sm:flex" onClick={(e) => e.stopPropagation()}>
          <button onClick={nextLang} className="flex h-8 items-center gap-1.5 rounded-full bg-hivis px-3 text-[11px] font-bold text-ink shadow-card sm:h-11 sm:px-4 sm:text-sm" aria-label="Change caption language">
            <span className="rounded border border-ink px-1 text-[9px] leading-tight sm:text-[10px]">CC</span>
            {lang === "en" ? "English" : lang === "pa" ? "ਪੰਜਾਬੀ" : "हिन्दी"}
          </button>
          <button onClick={toggle} className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-white shadow-card sm:h-11 sm:w-11" aria-label={playing ? "Pause" : "Play"}>
            {playing ? <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg> : <svg viewBox="0 0 24 24" className="ml-0.5 h-3.5 w-3.5 fill-current"><path d="M7 4l13 8-13 8z" /></svg>}
          </button>
        </div>

        {/* Big play / replay overlay */}
        {(!playing && (ended || t === 0 || userPaused)) && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink/30 backdrop-blur-[2px]">
            <span className="flex items-center gap-3 rounded-full bg-white py-2 pl-2 pr-5 text-sm font-bold text-ink shadow-float sm:py-3 sm:pl-3 sm:pr-7 sm:text-lg">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-cobalt-600 text-white sm:h-14 sm:w-14"><svg viewBox="0 0 24 24" className="ml-1 h-4 w-4 fill-current sm:h-6 sm:w-6"><path d="M7 4l13 8-13 8z" /></svg></span>
              {ended ? "Watch again" : `Watch the demo · ${fmt(TOTAL)}`}
            </span>
          </div>
        )}
      </div>

      {/* Mobile: captions and controls sit under the frame */}
      <div className="mt-3 flex items-start gap-2 sm:hidden">
        <p key={scene.key + lang} className="flex-1 animate-rise text-[15px] font-semibold leading-snug text-white">{scene.cap[lang]}</p>
        <button onClick={nextLang} className="flex h-9 flex-none items-center gap-1 rounded-full bg-hivis px-3 text-xs font-bold text-ink" aria-label="Change caption language">
          <span className="rounded border border-ink px-1 text-[9px] leading-tight">CC</span>{lang === "en" ? "EN" : lang === "pa" ? "ਪੰ" : "हि"}
        </button>
        <button onClick={toggle} className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-white text-ink" aria-label={playing ? "Pause" : "Play"}>
          {playing ? <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg> : <svg viewBox="0 0 24 24" className="ml-0.5 h-3.5 w-3.5 fill-current"><path d="M7 4l13 8-13 8z" /></svg>}
        </button>
      </div>

      {/* Chapter timeline */}
      <div className="mt-4 flex items-center gap-4">
        <div className="flex flex-1 gap-1">
          {SCENES.map((s, i) => {
            const start = SCENES.slice(0, i).reduce((a, x) => a + x.dur, 0);
            const fill = clamp((t - start) / s.dur);
            return (
              <button key={s.key} className="group/ch flex-1 text-left" style={{ flexGrow: s.dur }} aria-label={`Jump to ${s.label}`}
                onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); seek(start + ((e.clientX - r.left) / r.width) * s.dur); setUserPaused(false); }}>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/15 transition group-hover/ch:h-2.5"><div className="h-full rounded-full bg-hivis" style={{ width: `${fill * 100}%` }} /></div>
                <p className={`mt-2 hidden truncate text-xs font-semibold md:block ${i === idx ? "text-white" : "text-white/40"}`}>{s.label}</p>
              </button>
            );
          })}
        </div>
        <span className="text-sm font-semibold tabular-nums text-white/60 md:-mt-5">{fmt(t)} / {fmt(TOTAL)}</span>
      </div>
    </div>
  );
}

/* ── stage building blocks (all in 1280x720 stage pixels) ── */

function Bg({ className, children }: { className: string; children: React.ReactNode }) {
  return <div className={`absolute inset-0 overflow-hidden ${className}`}>{children}</div>;
}

function Headline({ p, a, b, light = false }: { p: number; a: string; b: string; light?: boolean }) {
  return (
    <div className="absolute left-[90px] top-1/2 -translate-y-1/2">
      <p className={`font-display text-[118px] font-extrabold leading-[0.9] tracking-[-0.055em] ${light ? "text-white" : "text-ink"}`} style={{ opacity: seg(p, 0, 0.12), transform: `translateY(${(1 - seg(p, 0, 0.15)) * 30}px)` }}>{a}</p>
      <p className={`font-display text-[118px] font-extrabold leading-[0.9] tracking-[-0.055em] ${light ? "text-hivis" : "text-cobalt-600"}`} style={{ opacity: seg(p, 0.08, 0.2), transform: `translateY(${(1 - seg(p, 0.08, 0.23)) * 30}px)` }}>{b}</p>
    </div>
  );
}

function Phone({ x, dark = false, children }: { x: number; dark?: boolean; children: React.ReactNode }) {
  return (
    <div className="absolute top-[40px] h-[640px] w-[330px] rounded-[48px] border-[11px] border-[#0b0d17] bg-[#0b0d17] shadow-float" style={{ left: x }}>
      <div className={`relative h-full overflow-hidden rounded-[37px] ${dark ? "bg-[#1b1d26]" : "bg-cream"}`}>
        <div className="absolute left-1/2 top-2.5 z-10 h-[26px] w-[96px] -translate-x-1/2 rounded-full bg-[#0b0d17]" />
        {children}
      </div>
    </div>
  );
}

function Pop({ p, at, children }: { p: number; at: number; children: React.ReactNode }) {
  const k = seg(p, at, at + 0.06);
  return <div style={{ opacity: k, transform: `translateY(${(1 - k) * 10}px)` }}>{children}</div>;
}

function Tap({ x, y, show }: { x: number; y: number; show: boolean }) {
  if (!show) return null;
  return <span className="absolute h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-hivis bg-hivis/30" style={{ left: x, top: y }} />;
}

function Notif({ p, at, title, body, accent = false }: { p: number; at: number; title: string; body: string; accent?: boolean }) {
  const k = seg(p, at, at + 0.1);
  return (
    <div className={`mt-6 rounded-2xl p-3.5 backdrop-blur ${accent ? "bg-hivis text-ink" : "bg-white/90 text-ink"}`} style={{ opacity: k, transform: `translateY(${(1 - k) * -40}px)` }}>
      <div className="flex items-center gap-2 text-[12px] font-semibold">
        <svg viewBox="0 0 512 512" style={{ width: 18, height: 18 }}><rect width="512" height="512" rx="120" fill="#0A4BF0" /><path d={MARK_PATH} fill="#fff" /></svg>
        {title}<span className="ml-auto font-normal opacity-60">now</span>
      </div>
      <p className="mt-1.5 text-[14px] leading-snug">{body}</p>
    </div>
  );
}
