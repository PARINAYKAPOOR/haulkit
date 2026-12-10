import { Logo } from "@/components/ui";

export const metadata = { title: "Privacy · Haulkit" };

const CONTACT = "haulkit.login@gmail.com";

/** Plain-language privacy note for the free pilot. Have a lawyer review it before charging customers. */
export default function Privacy() {
  const sections: [string, React.ReactNode][] = [
    ["What we collect", <>Your name, email or phone number, company details and trucks. The receipts, voice notes, trip notes and papers (licences, insurance, cab cards) you or your drivers send us.</>],
    ["Why", <>Only to run your back office: sort expenses, prepare IFTA drafts, remind you before papers expire and show your numbers on the dashboard. We never sell your data or use it for ads.</>],
    ["Where it is stored", <>Your files and records are stored on secure servers in the United States (Oregon). To read a receipt or a voice note, its contents are sent to our AI providers (Anthropic, and OpenAI for voice), who may also process them outside Canada. They do not use it to train their models.</>],
    ["Who can see it", <>The owner of your company sees everything for that company. Drivers see only what they sent. A Haulkit reviewer checks receipts and papers so mistakes don&apos;t reach your books. Nobody else.</>],
    ["How long we keep it", <>As long as your account is open. Ask us and we delete your account and files within 30 days, except records the law requires us to keep.</>],
    ["Free pilot", <>Haulkit is in a free test with a small group of drivers. Things may change as we learn. We will tell you before anything important changes.</>],
    ["Questions or deletion", <>Email <a className="font-semibold text-hivis" href={`mailto:${CONTACT}`}>{CONTACT}</a>.</>],
  ];
  return (
    <main className="min-h-screen bg-night px-5 py-8 text-white sm:py-14">
      <div className="mx-auto max-w-2xl">
        <Logo light />
        <p className="mt-12 text-[13px] font-bold uppercase tracking-[0.08em] text-hivis">Privacy</p>
        <h1 className="mt-2 font-display text-[2.6rem] font-extrabold leading-[1.05] tracking-[-0.05em] sm:text-[3.2rem]">Your data, in plain words.</h1>
        <p className="mt-4 text-lg text-white/60">Last updated December 2026.</p>
        <div className="mt-10 divide-y divide-white/[0.08] border-y border-white/[0.08]">
          {sections.map(([h, b]) => (
            <section key={h} className="grid gap-2 py-6 sm:grid-cols-[180px_1fr] sm:gap-8">
              <h2 className="font-bold">{h}</h2>
              <p className="text-[16px] leading-relaxed text-white/70">{b}</p>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
