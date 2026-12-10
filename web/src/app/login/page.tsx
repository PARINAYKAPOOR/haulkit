"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo, Spinner } from "@/components/ui";
import { api, fmtPhone, setToken, type User } from "@/lib/api";
import { homeFor, useSession } from "@/lib/session";
import { LANGS } from "@/lib/i18n";
import { PHOTOS, photo } from "@/components/landing/photos";

// Punjabi and Hindi are drafts: have a native speaker check them.
const copy = {
  en: { title: "Sign in to Haulkit", subEmail: "We'll email you a 6-digit code. No password.", subPhone: "We'll text you a 6-digit code. No password.", email: "Email address", phone: "Mobile number", sendEmail: "Email me a code", sendPhone: "Text me a code", code: "Enter the code", sentTo: "Sent to", verify: "Continue", change: "Change", resend: "Resend code", useEmail: "Use email instead", usePhone: "Use phone instead", spam: "Not there? Check your spam or junk folder." },
  pa: { title: "Haulkit ਵਿੱਚ ਲੌਗ ਇਨ ਕਰੋ", subEmail: "ਅਸੀਂ ਈਮੇਲ 'ਤੇ 6 ਅੰਕਾਂ ਦਾ ਕੋਡ ਭੇਜਾਂਗੇ। ਪਾਸਵਰਡ ਨਹੀਂ।", subPhone: "ਅਸੀਂ 6 ਅੰਕਾਂ ਦਾ ਕੋਡ ਭੇਜਾਂਗੇ। ਪਾਸਵਰਡ ਨਹੀਂ।", email: "ਈਮੇਲ", phone: "ਮੋਬਾਈਲ ਨੰਬਰ", sendEmail: "ਈਮੇਲ 'ਤੇ ਕੋਡ ਭੇਜੋ", sendPhone: "ਕੋਡ ਭੇਜੋ", code: "ਕੋਡ ਪਾਓ", sentTo: "ਭੇਜਿਆ", verify: "ਅੱਗੇ", change: "ਬਦਲੋ", resend: "ਫਿਰ ਭੇਜੋ", useEmail: "ਈਮੇਲ ਵਰਤੋ", usePhone: "ਫ਼ੋਨ ਵਰਤੋ", spam: "ਨਹੀਂ ਮਿਲਿਆ? ਸਪੈਮ ਫੋਲਡਰ ਵੇਖੋ।" },
  hi: { title: "Haulkit में लॉग इन करें", subEmail: "हम ईमेल पर 6 अंकों का कोड भेजेंगे। पासवर्ड नहीं।", subPhone: "हम 6 अंकों का कोड भेजेंगे। पासवर्ड नहीं।", email: "ईमेल", phone: "मोबाइल नंबर", sendEmail: "ईमेल पर कोड भेजें", sendPhone: "कोड भेजें", code: "कोड डालें", sentTo: "भेजा गया", verify: "आगे", change: "बदलें", resend: "फिर भेजें", useEmail: "ईमेल इस्तेमाल करें", usePhone: "फ़ोन इस्तेमाल करें", spam: "नहीं मिला? स्पैम फ़ोल्डर देखें।" },
};

/** Digits only, drop the +1 iOS autofill adds, cap at 10, show as "780 555 0101". */
function typePhone(v: string): string {
  let d = v.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  d = d.slice(0, 10);
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(" ");
}

export default function Login() {
  const router = useRouter();
  const { me, loading, lang, setLang, refresh } = useSession();
  const [step, setStep] = useState<"contact" | "code">("contact");
  const [via, setVia] = useState<"email" | "phone">("email");
  const [opts, setOpts] = useState({ email: true, sms: false });
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const codeRef = useRef<HTMLInputElement>(null);
  const c = copy[lang];

  useEffect(() => {
    if (!loading && me) router.replace(homeFor(me));
  }, [loading, me, router]);

  useEffect(() => {
    api<{ email: boolean; sms: boolean }>("/auth/options").then((o) => {
      setOpts(o);
      if (!o.email && o.sms) setVia("phone");
    }).catch(() => {});
  }, []);

  const contact = via === "email" ? { email: email.trim() } : { phone };
  const shown = via === "email" ? email.trim() : fmtPhone(phone);
  const ready = via === "email" ? /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) : phone.replace(/\D/g, "").length >= 10;

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api("/auth/request-otp", { method: "POST", json: contact });
      setStep("code");
      setTimeout(() => codeRef.current?.focus(), 50);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ token: string; user: User }>("/auth/verify", { method: "POST", json: { ...contact, code } });
      setToken(r.token);
      const m = await refresh();
      router.replace(homeFor(m));
    } catch (e: any) {
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-night text-white lg:grid-cols-[1fr_1.05fr]">
      <aside className="relative hidden overflow-hidden bg-ink-night text-white lg:block">
        <img src={photo(PHOTOS.blueRig, 1400)} alt="A blue semi truck on a wet road at golden hour" className="absolute inset-0 h-full w-full object-cover opacity-70" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-night via-ink-night/40 to-ink-night/30" />
        <div className="relative flex h-full flex-col justify-between p-10">
          <Logo light />
          <div>
            <h2 className="display text-6xl">Less paperwork. More <span className="mark">miles.</span></h2>
            <p className="mt-5 max-w-md text-lg text-white/75">Receipts, IFTA and renewals, handled from your phone in Punjabi, Hindi or English.</p>
          </div>
        </div>
      </aside>
      <section className="flex min-h-screen flex-col">
      <div className="flex items-center justify-between px-4 py-4 sm:px-8 sm:py-6">
        <Logo className="lg:invisible" light />
        <div className="flex gap-1 rounded-full border border-white/10 bg-white/5 p-1 text-sm">
          {LANGS.map((l) => (
            <button key={l.code} onClick={() => setLang(l.code)} className={`rounded-full px-3 py-1.5 font-semibold transition ${lang === l.code ? "bg-hivis text-ink" : "text-white/60"}`}>
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-1 items-start justify-center px-4 pt-10 sm:items-center sm:pt-0">
        <div className="w-full max-w-sm">
          <p className="eyebrow text-hivis">Haulkit</p>
          <h1 className="display mt-3 text-5xl">{c.title}</h1>
          <p className="mt-3 text-lg text-white/60">{via === "email" ? c.subEmail : c.subPhone}</p>

          {step === "contact" ? (
            <form onSubmit={sendCode} className="mt-8">
              {via === "email" ? (
                <>
                  <label className="label text-white/70" htmlFor="email">{c.email}</label>
                  <input id="email" type="email" className="input border-white/10 bg-white/5 text-lg text-white placeholder:text-white/30 focus:border-hivis focus:ring-hivis/20" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
                </>
              ) : (
                <>
                  <label className="label text-white/70" htmlFor="phone">{c.phone}</label>
                  <div className="flex gap-2">
                    <span className="input flex w-auto items-center border-white/10 bg-white/5 font-semibold text-white/60">+1</span>
                    <input id="phone" className="input border-white/10 bg-white/5 text-lg tracking-wide text-white placeholder:text-white/30 focus:border-hivis focus:ring-hivis/20" inputMode="tel" autoComplete="tel" placeholder="780 555 0101" value={phone} onChange={(e) => setPhone(typePhone(e.target.value))} required autoFocus />
                  </div>
                </>
              )}
              <button className="btn-hivis mt-5 w-full py-4 text-base" disabled={busy || !ready}>
                {busy ? <Spinner /> : via === "email" ? c.sendEmail : c.sendPhone}
              </button>
              {opts.email && opts.sms && (
                <button type="button" onClick={() => { setVia(via === "email" ? "phone" : "email"); setErr(""); }} className="mt-4 w-full text-center text-sm font-semibold text-white/60 hover:text-white">
                  {via === "email" ? c.usePhone : c.useEmail}
                </button>
              )}
            </form>
          ) : (
            <form onSubmit={verify} className="mt-8">
              <label className="label text-white/70" htmlFor="code">{c.code}</label>
              <input
                id="code" ref={codeRef} className="input border-white/10 bg-white/5 text-center text-3xl font-bold tracking-[0.5em] text-white focus:border-hivis focus:ring-hivis/20" inputMode="numeric" autoComplete="one-time-code"
                maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} required
              />
              <p className="mt-2 text-sm text-white/50">{c.sentTo} {shown}</p>
              {via === "email" && <p className="mt-1 text-sm text-white/40">{c.spam}</p>}
              <button className="btn-hivis mt-5 w-full py-4 text-base" disabled={busy || code.length !== 6}>
                {busy ? <Spinner /> : c.verify}
              </button>
              <div className="mt-4 flex justify-between text-sm font-semibold text-hivis">
                <button type="button" onClick={() => { setStep("contact"); setCode(""); }}>{c.change}</button>
                <button type="button" onClick={() => sendCode()}>{c.resend}</button>
              </div>
            </form>
          )}
          {err && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{err}</p>}

          <p className="mt-8 text-[13px] leading-relaxed text-white/45">
            Your receipts and papers are stored in Canada. AI reads them and a Haulkit reviewer checks them. We never sell your data.{" "}
            <Link href="/privacy" className="font-semibold text-white/70 underline underline-offset-2 hover:text-white">Privacy</Link>
          </p>

          {process.env.NODE_ENV !== "production" && (
            <div className="mt-10 rounded-xl border border-dashed border-white/15 p-4 text-xs text-white/50">
              <p className="font-semibold text-white/80">Dev logins (code 000000)</p>
              <p className="mt-1">Owner 780 555 0101 · Driver 780 555 0102 · Reviewer 780 555 0199</p>
            </div>
          )}
        </div>
      </div>
      </section>
    </main>
  );
}
