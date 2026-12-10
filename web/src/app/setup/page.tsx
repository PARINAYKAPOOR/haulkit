"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon, Logo, Spinner } from "@/components/ui";
import { api, type Me } from "@/lib/api";
import { homeFor, useSession } from "@/lib/session";
import { LANGS } from "@/lib/i18n";

export default function Setup() {
  const router = useRouter();
  const { me, loading, lang, setLang, refresh } = useSession();
  const [name, setName] = useState("");
  const [legal, setLegal] = useState("");
  const [nsc, setNsc] = useState("");
  const [trucks, setTrucks] = useState([{ unit_no: "1", plate: "" }]);
  const [iDrive, setIDrive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!me) router.replace("/login");
    else if (me.company) router.replace(homeFor(me));
  }, [loading, me, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api<Me>("/onboarding", {
        method: "POST",
        json: { name, legal_name: legal, language: lang, nsc_number: nsc || null, i_drive: iDrive, trucks: trucks.map((t) => ({ unit_no: t.unit_no, plate: t.plate || null })) },
      });
      const m = await refresh();
      router.replace(homeFor(m));
    } catch (e: any) {
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-mist">
      <div className="mx-auto max-w-lg px-4 py-6">
        <Logo />
        <form onSubmit={submit} className="card mt-6 p-6 sm:p-8">
          <p className="eyebrow">Step 1 of 1</p>
          <h1 className="mt-2 display text-4xl">Set up your company</h1>
          <p className="mt-1 text-ink-soft">Takes a minute. You can add drivers later.</p>

          <div className="mt-6 space-y-4">
            <div>
              <span className="label">Language for messages</span>
              <div className="grid grid-cols-3 gap-2">
                {LANGS.map((l) => (
                  <button type="button" key={l.code} onClick={() => setLang(l.code)} className={`rounded-xl border px-3 py-3 font-semibold transition ${lang === l.code ? "border-cobalt-600 bg-cobalt-50 text-cobalt-700" : "border-line"}`}>
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="label" htmlFor="n">Your name</label>
              <input id="n" className="input" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Harpreet Sandhu" />
            </div>
            <div>
              <label className="label" htmlFor="l">Business name</label>
              <input id="l" className="input" value={legal} onChange={(e) => setLegal(e.target.value)} required placeholder="Sandhu Transport Ltd." />
            </div>
            <div>
              <label className="label" htmlFor="nsc">NSC number <span className="text-ink-faint">(optional)</span></label>
              <input id="nsc" className="input" value={nsc} onChange={(e) => setNsc(e.target.value)} placeholder="AB123-4567" />
            </div>
            <div>
              <span className="label">Trucks</span>
              <div className="space-y-2">
                {trucks.map((t, i) => (
                  <div key={i} className="flex gap-2">
                    <input className="input w-28" value={t.unit_no} aria-label="Unit number" onChange={(e) => setTrucks(trucks.map((x, j) => (j === i ? { ...x, unit_no: e.target.value } : x)))} placeholder="Unit #" required />
                    <input className="input" value={t.plate} aria-label="Plate" onChange={(e) => setTrucks(trucks.map((x, j) => (j === i ? { ...x, plate: e.target.value } : x)))} placeholder="Plate (optional)" />
                    {trucks.length > 1 && (
                      <button type="button" className="px-2 text-ink-faint hover:text-ink" onClick={() => setTrucks(trucks.filter((_, j) => j !== i))} aria-label="Remove truck"><Icon.X className="h-5 w-5" /></button>
                    )}
                  </div>
                ))}
              </div>
              <button type="button" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-cobalt-600" onClick={() => setTrucks([...trucks, { unit_no: String(trucks.length + 1), plate: "" }])}>
                <Icon.Plus className="h-4 w-4" /> Add truck
              </button>
            </div>
            {trucks.length === 1 && (
              <label className="flex items-center gap-3 rounded-xl bg-mist px-4 py-3 text-sm font-medium">
                <input type="checkbox" checked={iDrive} onChange={(e) => setIDrive(e.target.checked)} className="h-5 w-5 accent-cobalt-600" />
                I drive this truck myself
              </label>
            )}
          </div>
          {err && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{err}</p>}
          <button className="btn-primary mt-6 w-full py-4 text-base" disabled={busy}>{busy ? <Spinner /> : "Finish setup"}</button>
          <p className="mt-4 text-center text-xs text-ink-faint">By continuing you agree to the Terms and Privacy Policy. Your data is stored securely and never sold.</p>
        </form>
      </div>
    </main>
  );
}
