/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { Icon, Logo } from "@/components/ui";
import Nav from "@/components/landing/Nav";
import Hero from "@/components/landing/Hero";
import DemoVideo from "@/components/landing/DemoVideo";
import { LanguageDemo, SavingsCalc } from "@/components/landing/Interactive";
import { PHOTOS, photo } from "@/components/landing/photos";
import { Reveal } from "@/components/landing/motion";
import { IftaLive, ReceiptsLive, RenewalsLive, VaultLive } from "@/components/landing/Live";
import { DashboardLive } from "@/components/landing/OwnerLive";

/*
 * Dark-first and minimal, modelled on vkit's section rhythm:
 * numbered kicker -> short two-line head -> bold lede -> two descriptive sentences
 * -> a quiet detail row -> one solid button and one arrow link.
 */

const plans = [
  { name: "Owner-operator", price: 29, for: "1 to 5 trucks. Everything included, checked by a real person.", featured: true, items: ["Receipts by photo, voice or text", "Punjabi, Hindi and English", "Flagged receipts checked by a person", "Owner dashboard: cost by truck and per km", "Quarterly IFTA draft, checked by a person", "Document vault and renewal texts", "Accountant-ready export, any time"] },
  { name: "Fleet", price: 25, for: "6 trucks and up. Same service, lower price per truck.", items: ["Everything in Owner-operator", "Free logins for every driver", "Fleet dashboard, every truck on one screen", "Priority support from a real person"] },
];

const faqs = [
  { q: "Is my data safe?", a: "Your documents are stored in Canada, encrypted, and only reachable through short-lived private links. Each company's data is walled off from every other company, and every staff action is logged. We never let AI providers train on your data." },
  { q: "Do you file my IFTA for me?", a: "We prepare everything: the draft return, the numbers by province and the gaps to fix. You approve it and file in TRACS, or hand it to your accountant. Nothing goes to government without your OK." },
  { q: "What if a receipt is read wrong?", a: "Every receipt is read back to you and you tap Yes or Fix. Anything unclear, over $1,000, from a new vendor, or a possible duplicate goes to a real person on our team before it's saved. Every IFTA draft is checked by a person too." },
  { q: "Can my drivers use it?", a: "Yes. Add their phone numbers and they log in with a text code, no password. Drivers see the camera, their own uploads and their truck's documents. They never see your money. Driver logins are always free; you only pay per truck." },
  { q: "Do I need to download an app?", a: "No app store. Open Haulkit in your phone's browser, tap “Add to Home Screen”, and it works like an app. Photos taken with no signal send themselves when you're back in range." },
  { q: "What languages does it speak?", a: "English, Punjabi and Hindi. Send a voice note or a text in any of them and the read-back comes in the same language. Your books stay in English for your accountant." },
];

type Tone = "dark" | "light" | "blue";

/**
 * Per-section colour accents, the way vkit tints each block:
 * a tinted kicker, an accent-coloured benefit line and a muted body with a white lead-in.
 */
const TINT = {
  blue: { kicker: "text-[#D2E0FF]", lede: "text-[#F3E6AE]", body: "text-[#E8EFFF]/85", num: "text-[#F3E6AE]" },
  sky: { kicker: "text-[#AAC2FF]", lede: "text-hivis", body: "text-[#D1D9EB]/80", num: "text-hivis" },
  cream: { kicker: "text-[#F3E6AE]/80", lede: "text-[#F3E6AE]", body: "text-white/65", num: "text-[#F3E6AE]" },
  navy: { kicker: "text-[#AAC2FF]", lede: "text-[#F3E6AE]", body: "text-[#D1D9EB]/85", num: "text-[#F3E6AE]" },
  plain: { kicker: "text-white/60", lede: "text-white", body: "text-white/65", num: "text-hivis" },
};
type Tint = keyof typeof TINT;

/** White lead-in inside muted body copy. */
function B({ children }: { children: React.ReactNode }) {
  return <strong className="font-semibold text-white">{children}</strong>;
}

/** The repeating copy block for each product section. */
function SectionCopy({ n, kicker, title, lede, body, steps, meta, cta, link, note, feature, tone = "dark", tint = "plain" }: {
  n?: string; kicker: string; title: React.ReactNode; lede?: string; body: React.ReactNode; steps?: string[]; meta?: string[];
  cta?: { label: string; href: string }; link?: { label: string; href: string }; note?: string;
  feature?: { label: string; title: string; text: string; link?: { label: string; href: string } }; tone?: Tone; tint?: Tint;
}) {
  const light = tone === "light"; // dark text on a bright block
  const blue = tone === "blue";
  const t = TINT[blue ? "blue" : tint];
  const soft = light ? "text-ink/70" : t.body;
  return (
    <div className="max-w-[560px]">
      <Reveal>
        <p className={`kicker ${light ? "text-ink/70" : t.kicker}`}>
          {n && <span className={light ? "text-ink" : blue ? "" : "text-hivis"}>{n} / </span>}{kicker}
        </p>
      </Reveal>
      <Reveal delay={90}><h2 className={`h-section mt-5 ${light ? "text-ink" : "text-white"}`}>{title}</h2></Reveal>
      {lede && <Reveal delay={180}><p className={`lede mt-6 ${light ? "text-ink" : t.lede}`}>{lede}</p></Reveal>}
      <Reveal delay={240}><p className={`body-copy ${lede ? "mt-3" : "mt-7"} ${soft}`}>{body}</p></Reveal>
      {steps && (
        <Reveal delay={300}>
          <ol className="mt-8 grid grid-cols-3 border-y border-white/15">
            {steps.map((x, i) => (
              <li key={x} className={`py-4 pr-3 ${i > 0 ? "border-l border-white/15 pl-4" : ""}`}>
                <span className={`block text-[11px] font-bold tracking-[0.08em] ${t.num}`}>0{i + 1}</span>
                <span className="mt-1 block text-[14px] font-semibold leading-snug text-white sm:text-[15px]">{x}</span>
              </li>
            ))}
          </ol>
        </Reveal>
      )}
      {feature && (
        <Reveal delay={310}>
          <div className={`mt-8 border-l-2 pl-5 ${light ? "border-ink/30" : "border-white/35"}`}>
            <p className={`text-[12px] font-bold uppercase tracking-[0.08em] ${light ? "text-ink/60" : t.kicker}`}>{feature.label}</p>
            <p className={`mt-1.5 font-display text-[1.75rem] font-extrabold leading-tight tracking-[-0.045em] sm:text-[2rem] ${light ? "text-ink" : "text-white"}`}>{feature.title}</p>
            <p className={`mt-2 max-w-[440px] text-[15px] leading-[1.5] sm:text-base ${soft}`}>{feature.text}</p>
            {feature.link && <a href={feature.link.href} className={`link-arrow mt-4 inline-block text-[15px] font-semibold sm:text-[17px] ${light ? "text-ink" : "text-white"}`}>{feature.link.label} <span aria-hidden>↗</span></a>}
          </div>
        </Reveal>
      )}
      {meta && (
        <Reveal delay={330}>
          <p className={`meta-row mt-6 ${light ? "text-ink/60" : "text-white/45"}`}>
            {meta.map((m, i) => <span key={m}>{i > 0 && <span className="mr-2 opacity-50">·</span>}{m}</span>)}
          </p>
        </Reveal>
      )}
      {(cta || link) && (
        <Reveal delay={400}>
          <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
            {cta && <Link href={cta.href} className={`btn px-7 py-4 text-[17px] font-bold ${light ? "bg-ink text-white hover:bg-black" : blue ? "bg-hivis text-ink hover:bg-white" : "bg-white text-ink hover:bg-hivis"}`}>{cta.label} <span aria-hidden>↗</span></Link>}
            {link && <a href={link.href} className={`link-arrow text-base font-semibold ${light ? "text-ink" : "text-white"}`}>{link.label} <span aria-hidden>↗</span></a>}
          </div>
        </Reveal>
      )}
      {note && <Reveal delay={470}><p className={`mt-6 text-[15px] font-medium sm:text-base ${light ? "text-ink/55" : blue ? "text-[#E8EFFF]/85" : "text-white/45"}`}>{note}</p></Reveal>}
    </div>
  );
}

/** Small caption under a live demo. */
function Caption({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`mt-4 text-[13px] text-white/45 ${className}`}>{children}</p>;
}

/** Intro block for the non-product sections. */
function Intro({ kicker, title, lede, center = false, tone = "dark" }: { kicker: string; title: React.ReactNode; lede?: string; center?: boolean; tone?: Tone }) {
  const light = tone === "light";
  return (
    <Reveal className={center ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
      <p className={`kicker ${light ? "text-ink/70" : "text-[#AAC2FF]"}`}>{kicker}</p>
      <h2 className={`h-section mt-6 ${light ? "text-ink" : "text-white"}`}>{title}</h2>
      {lede && <p className={`body-copy mt-6 max-w-2xl ${center ? "mx-auto" : ""} ${light ? "text-ink/70" : "text-white/65"}`}>{lede}</p>}
    </Reveal>
  );
}

export default function Landing() {
  return (
    <main className="overflow-x-clip bg-night text-white">
      <Nav />
      <Hero />

      {/* ───────── DEMO VIDEO ───────── */}
      <section id="demo" className="glow-night scroll-mt-24 py-24 lg:py-36">
        <div className="wrap">
          <Intro center kicker="Product demo · 43 seconds" title={<>See a week of paperwork <span className="text-hivis">disappear.</span></>}
            lede="A fuel slip, a Punjabi voice note, the owner's dashboard, the quarterly IFTA draft and a renewal reminder, start to finish. Tap CC to switch the captions to ਪੰਜਾਬੀ or हिन्दी." />
          <Reveal delay={150} className="mx-auto mt-14 max-w-[1400px]">
            <DemoVideo />
          </Reveal>
        </div>
      </section>

      {/* ───────── 01 RECEIPTS (blue grid) ───────── */}
      <section id="receipts" className="blue-grid relative scroll-mt-16">
        <div className="wrap grid items-center gap-14 py-20 sm:py-24 lg:grid-cols-2 lg:gap-24 lg:py-[110px]">
          <SectionCopy
            tone="blue" n="01" kicker="Every receipt. Filed the same day."
            title={<>Receipts.<br /><span className="text-[#F3E6AE]">Snap it.<br />It&apos;s sorted.</span></>}
            lede="Your shoebox, now in your pocket."
            body={<><B>Take a photo of a fuel slip, repair invoice, toll or scale ticket.</B> Haulkit reads the vendor, date, amount, GST and litres, picks the truck and province, and asks you one thing: correct?</>}
            steps={["Snap the receipt", "Tap Yes", "It's in your books"]}
            feature={{
              label: "Included in every plan",
              title: "Unlimited receipts.",
              text: "No per-receipt fees. Over $1,000, new vendors and anything unclear go to a person before they're saved.",
              link: { label: "Compare plans", href: "#pricing" },
            }}
            cta={{ label: "Start filing free", href: "/login" }}
            link={{ label: "Watch it read a receipt", href: "#demo" }}
            note="Fuel · Repairs · Tires · Tolls · Scales · Meals"
          />
          <Reveal delay={150} className="lg:justify-self-center"><ReceiptsLive /><Caption className="text-center text-[#E3EAFF]/70">Sample receipts. Yours are read the same way.</Caption></Reveal>
        </div>
      </section>

      {/* ───────── 02 OWNER DASHBOARD (night) ───────── */}
      <section id="dashboard" className="glow-night scroll-mt-16 py-24 lg:py-32">
        <div className="wrap grid items-center gap-14 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16 xl:gap-20">
          <SectionCopy
            tint="sky" n="02" kicker="For the owner. Every truck, one screen."
            title={<>Dashboard.<br /><span className="text-hivis">Every dollar,<br />every truck.</span></>}
            lede="Know where the money went, before month end."
            body={<><B>Every receipt your drivers snap lands here the moment they tap Yes,</B> sorted by truck and category. See this month&apos;s spend, cost per kilometre, what&apos;s waiting for your OK, where the IFTA draft stands and every renewal coming up.</>}
            feature={{
              label: "Your drivers, your rules",
              title: "Drivers never see your money.",
              text: "They get the camera, their own uploads and their truck's papers. You get the whole picture, and an accountant-ready export any time.",
              link: { label: "How driver logins work", href: "#faq" },
            }}
            cta={{ label: "Start your free month", href: "/login" }}
            link={{ label: "See plans", href: "#pricing" }}
            note="Cost by truck · Cost per km · Approvals · IFTA · Renewals · CSV export"
          />
          <Reveal delay={150} variant="zoom"><DashboardLive /><Caption>Sample data for a three-truck operation.</Caption></Reveal>
        </div>
      </section>

      {/* ───────── 03 IFTA (night) ───────── */}
      <section id="ifta" className="flex min-h-[100svh] items-center bg-night-2">
        <div className="wrap grid items-center gap-16 py-28 lg:grid-cols-2 lg:gap-24">
          <div className="lg:order-2">
            <SectionCopy
              tint="cream" n="03" kicker="Your quarterly return, already started"
              title={<>IFTA.<br /><span className="text-hivis">Drafted for you.</span></>}
              lede="Every km. Every litre. Every province."
              body={<><B>Kilometres come from your trip notes and voice messages, litres from your fuel receipts,</B> sorted by province all quarter long. Two weeks before the deadline you get a draft return with the net tax owing and any gaps flagged, checked by a person first.</>}
              steps={["Trips and fuel add up", "Draft 2 weeks early", "You approve it"]}
              cta={{ label: "Start your free month", href: "/login" }}
              link={{ label: "How the draft is checked", href: "#faq" }}
              note="You approve it and file in TRACS. Nothing goes to government without your OK."
            />
          </div>
          <div className="relative lg:order-1">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[2rem]">
              <Reveal variant="zoom" className="h-full w-full">
                <img src={photo(PHOTOS.snowHighway, 1400)} alt="A semi truck on a snowy highway interchange at sunset" className="h-full w-full object-cover opacity-80" loading="lazy" />
              </Reveal>
              <div className="absolute inset-0 bg-gradient-to-t from-night-2 via-night-2/20 to-transparent" />
            </div>
            <Reveal delay={250}><IftaLive /></Reveal>
          </div>
        </div>
      </section>

      {/* ───────── 03 RENEWALS (hi-vis) ───────── */}
      <section id="renewals" className="glow-navy flex min-h-[100svh] items-center">
        <div className="wrap grid items-center gap-16 py-28 lg:grid-cols-2 lg:gap-24">
          <SectionCopy
            tint="navy" n="04" kicker="Nothing expires on you"
            title={<>Renewals.<br /><span className="text-hivis">On your radar.</span></>}
            lede="A text at 60, 30 and 7 days. Before it costs you."
            body={<><B>Send a photo of your insurance, IRP cab card, CVIP, licence or medical once.</B> Haulkit reads the expiry date and texts you before it lapses. Reply with a photo of the new one and the reminder closes itself.</>}
            steps={["Photo it once", "Get a text", "Reply with the new one"]}
            meta={["Insurance", "IRP cab card", "CVIP", "Licence", "Medical", "Permits"]}
            cta={{ label: "Set up reminders free", href: "/login" }}
          />
          <Reveal delay={150}><RenewalsLive /></Reveal>
        </div>
      </section>

      {/* ───────── 04 VAULT (photo) ───────── */}
      <section className="relative flex min-h-[100svh] items-end overflow-hidden bg-night">
        <Reveal variant="zoom" className="absolute inset-0">
          <img src={photo(PHOTOS.blueRig, 2200)} alt="A blue semi truck on a wet road at golden hour" className="h-full w-full object-cover" loading="lazy" />
        </Reveal>
        <div className="absolute inset-0 bg-gradient-to-r from-night via-night/70 to-night/10" />
        <div className="absolute inset-0 bg-gradient-to-t from-night via-transparent to-transparent" />
        <div className="wrap relative grid items-end gap-12 pb-20 pt-40 lg:grid-cols-[1.2fr_1fr] lg:pb-28">
          <SectionCopy
            n="05" kicker="Your papers, wherever the truck is"
            title={<>Vault.<br />Cab card in <span className="mark">one tap.</span></>}
            lede="Ready at the scale, not lost in the glovebox."
            tint="cream"
            body={<><B>Every document lives on your phone, grouped by truck and driver.</B> Pull up the cab card at a roadside inspection, or just ask for it by voice. Drivers only ever see their own truck&apos;s papers.</>}
            meta={["Registration", "Insurance", "Permits", "Inspections"]}
          />
          <Reveal delay={300} className="lg:justify-self-end"><VaultLive /></Reveal>
        </div>
      </section>

      {/* ───────── 05 LANGUAGE ───────── */}
      <section className="bg-night py-28 lg:py-40">
        <div className="wrap grid items-center gap-16 lg:grid-cols-2 lg:gap-24">
          <SectionCopy
            tint="sky" n="06" kicker="Speaks the way you do"
            title={<>Punjabi. Hindi.<br /><span className="text-hivis">English.</span></>}
            lede="Talk to it like you talk to your dispatcher."
            body={<><B>Send a voice note at the pump or a quick text from the sleeper.</B> Haulkit understands it, reads it back in the same language, and keeps your books in clean English for your accountant.</>}
            meta={["Voice notes", "Texts", "Photos", "PDF files"]}
          />
          <Reveal delay={150}><LanguageDemo /></Reveal>
        </div>
      </section>

      {/* ───────── CALCULATOR (navy) ───────── */}
      <section id="calculator" className="glow-navy py-28 lg:py-40">
        <div className="wrap">
          <Intro kicker="The math on your Sundays" title={<>How many Sundays<br />do you <span className="text-hivis">get back?</span></>}
            lede="Move the sliders to match your week. Receipts, trip logs and renewals add up to more hours than most people think." />
          <Reveal delay={150} className="mt-14"><SavingsCalc /></Reveal>
        </div>
      </section>

      {/* ───────── PRICING ───────── */}
      <section id="pricing" className="bg-night-2 py-28 lg:py-40">
        <div className="wrap">
          <Intro center kicker="Pricing" title={<>Simple pricing.<br /><span className="text-hivis">Per truck.</span></>}
            lede="Every plan starts with a free month. No contract, no setup fee, cancel any time from your phone." />
          <div className="mx-auto mt-16 grid max-w-4xl gap-5 lg:grid-cols-2">
            {plans.map((p, i) => (
              <Reveal key={p.name} delay={i * 120} className={`relative flex flex-col rounded-[2rem] p-8 sm:p-10 ${p.featured ? "glow-cobalt shadow-lift" : "border border-white/10 bg-night-3"}`}>
                {p.featured && <span className="absolute -top-3.5 left-8 rounded-full bg-hivis px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-ink">Most popular</span>}
                <p className="font-display text-3xl font-extrabold tracking-tight">{p.name}</p>
                <p className="mt-2 min-h-[3rem] text-[15px] leading-snug text-white/65">{p.for}</p>
                <p className="mt-8 flex items-baseline gap-1.5"><span className="display text-7xl">${p.price}</span><span className="text-white/50">/ truck / month</span></p>
                <div className="my-8 h-px bg-white/10" />
                <ul className="flex-1 space-y-3.5">
                  {p.items.map((x) => (
                    <li key={x} className="flex gap-3 text-[15px] text-white/85"><Icon.Check className={`mt-0.5 h-5 w-5 flex-none ${p.featured ? "text-hivis" : "text-cobalt-300"}`} />{x}</li>
                  ))}
                </ul>
                <Link href="/login" className={`mt-12 py-4 text-base ${p.featured ? "btn-hivis" : "btn bg-white/10 text-white hover:bg-white/15"}`}>Start free month <span aria-hidden>↗</span></Link>
              </Reveal>
            ))}
          </div>
          <Reveal><p className="mt-10 text-center text-sm text-white/45">Prices in Canadian dollars, plus GST. Driver logins are free. You pay per truck, not per person.</p></Reveal>
        </div>
      </section>

      {/* ───────── FAQ ───────── */}
      <section id="faq" className="bg-night py-28 lg:py-40">
        <div className="wrap grid gap-14 lg:grid-cols-[1fr_1.5fr] lg:gap-24">
          <Reveal>
            <p className="kicker text-white/55">Before your first receipt</p>
            <h2 className="h-section mt-6">Good<br /><span className="text-hivis">questions.</span></h2>
            <p className="body-copy mt-6 text-white/65">Everything you need to know before you start. Something else on your mind? A person answers.</p>
          </Reveal>
          <div className="divide-y divide-white/10 border-y border-white/10">
            {faqs.map((f, i) => (
              <Reveal key={f.q} delay={i * 70}>
                <details className="group py-6">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-semibold tracking-[-0.01em] sm:text-xl [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full border border-white/20 text-xl font-normal transition group-open:rotate-45 group-open:border-hivis group-open:bg-hivis group-open:text-ink">+</span>
                  </summary>
                  <p className="body-copy mt-4 max-w-2xl pr-14 text-white/60">{f.a}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── CTA ───────── */}
      <section className="relative overflow-hidden bg-night">
        <Reveal variant="zoom" className="absolute inset-0">
          <img src={photo(PHOTOS.trailerSunset, 2200)} alt="A truck trailer at sunset" className="h-full w-full object-cover opacity-60" loading="lazy" />
        </Reveal>
        <div className="absolute inset-0 bg-gradient-to-t from-night via-night/50 to-night/60" />
        <div className="wrap relative py-36 text-center lg:py-48">
          <Reveal><p className="kicker text-hivis">Your next receipt. Your first quarter off.</p></Reveal>
          <Reveal delay={100}><h2 className="display mx-auto mt-6 max-w-5xl text-6xl sm:text-8xl">No more paperwork at <span className="mark">night.</span></h2></Reveal>
          <Reveal delay={200}><p className="body-copy mx-auto mt-7 max-w-xl text-white/70">Set up from your phone in about five minutes. Add your trucks, snap your first receipt, and let Haulkit take it from there.</p></Reveal>
          <Reveal delay={300}>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-x-7 gap-y-4">
              <Link href="/login" className="btn-hivis px-8 py-4 text-lg">Start your free month <span aria-hidden>↗</span></Link>
              <a href="#pricing" className="link-arrow text-lg text-white">Compare plans <span aria-hidden>↗</span></a>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ───────── FOOTER (small, quiet) ───────── */}
      <footer className="bg-night text-sm text-white/55">
        <div className="wrap grid gap-12 border-t border-white/10 pb-10 pt-16 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div>
            <Logo light size="sm" />
            <p className="mt-4 max-w-xs leading-relaxed">The back office for owner-operators: books, IFTA and renewals, from your phone.</p>
          </div>
          {[
            ["Product", [["Demo", "#demo"], ["Receipts", "#receipts"], ["IFTA", "#ifta"], ["Renewals", "#renewals"]]],
            ["Plans", [["Pricing", "#pricing"], ["Calculator", "#calculator"], ["FAQ", "#faq"]]],
            ["Account", [["Sign in", "/login"], ["Start free", "/login"]]],
          ].map(([h, links]) => (
            <div key={h as string}>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/35">{h as string}</p>
              <ul className="mt-4 space-y-2.5">
                {(links as string[][]).map(([l, href]) => <li key={l}><a href={href} className="text-white/70 transition hover:text-white">{l}</a></li>)}
              </ul>
            </div>
          ))}
        </div>
        <div className="wrap flex flex-col gap-3 border-t border-white/10 py-6 text-xs text-white/40 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Haulkit. Built for Alberta owner-operators.</p>
          <div className="flex gap-6">
            <Link href="/login" className="hover:text-white">Sign in ↗</Link>
            <a href="https://unsplash.com" className="hover:text-white">Photos: Unsplash</a>
          </div>
        </div>
      </footer>
    </main>
  );
}
