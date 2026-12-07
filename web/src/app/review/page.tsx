"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Empty, Logo, Spinner, money } from "@/components/ui";
import { api, fileUrl, type Message } from "@/lib/api";
import { useSession } from "@/lib/session";
import { CATEGORY_LABEL, DOC_LABEL } from "@/lib/i18n";

interface Queue {
  items: Message[];
  ifta: { id: string; company_name: string; year: number; quarter: number; totals: any }[];
}

export default function Review() {
  const { me, loading, signOut } = useSession();
  const router = useRouter();
  const [q, setQ] = useState<Queue | null>(null);
  const [sel, setSel] = useState<Message | null>(null);

  const load = useCallback(() => {
    api<Queue>("/review").then((d) => {
      setQ(d);
      setSel((s) => d.items.find((i) => i.id === s?.id) ?? d.items[0] ?? null);
    });
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!me) router.replace("/login");
    else if (me.user.role !== "reviewer" && me.user.role !== "superadmin") router.replace("/dashboard");
    else load();
  }, [loading, me, router, load]);

  if (!q) return <div className="flex min-h-screen items-center justify-center text-cobalt-600"><Spinner className="h-8 w-8" /></div>;

  return (
    <div className="min-h-screen bg-mist">
      <header className="flex items-center justify-between border-b border-line bg-white px-6 py-4">
        <div className="flex items-center gap-4">
          <Logo />
          <span className="chip bg-ink text-white">Review queue</span>
        </div>
        <button onClick={signOut} className="text-sm font-semibold text-ink-soft">Sign out</button>
      </header>
      <div className="mx-auto grid max-w-7xl gap-6 p-6 lg:grid-cols-[360px_1fr]">
        <aside className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">{q.items.length} items · oldest first</p>
          {q.items.length === 0 && <Empty>Queue is clear.</Empty>}
          {q.items.map((m) => (
            <button key={m.id} onClick={() => setSel(m)} className={`card block w-full p-4 text-left transition ${sel?.id === m.id ? "border-cobalt-600 ring-4 ring-cobalt-100" : ""}`}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold capitalize">{m.kind || "unknown"}</span>
                <span className="text-xs text-ink-faint">{new Date(m.created_at + "Z").toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
              </div>
              <p className="mt-1 truncate text-sm text-ink-soft">{m.company_name}</p>
              <div className="mt-2 flex flex-wrap gap-1">{(m.result?.review_reasons ?? []).map((r) => <span key={r} className="chip bg-orange-50 text-orange-700">{r}</span>)}</div>
            </button>
          ))}
          {q.ifta.length > 0 && (
            <>
              <p className="pt-4 text-xs font-semibold uppercase tracking-wider text-ink-faint">IFTA drafts</p>
              {q.ifta.map((i) => <IftaItem key={i.id} item={i} onDone={load} />)}
            </>
          )}
        </aside>
        <main>{sel ? <Detail key={sel.id} m={sel} onDone={load} /> : <Empty>Select an item.</Empty>}</main>
      </div>
    </div>
  );
}

function Detail({ m, onDone }: { m: Message; onDone: () => void }) {
  const e = m.expense;
  const d = m.document;
  const [f, setF] = useState<Record<string, any>>(() =>
    m.kind === "receipt" && e
      ? { vendor: e.vendor ?? "", date: e.date ?? "", amount: e.amount, gst: e.gst ?? "", province: e.province ?? "", category: e.category, litres: e.litres ?? "" }
      : m.kind === "document" && d
        ? { doc_type: d.doc_type, title: d.title ?? "", expiry_date: d.expiry_date ?? "", issue_date: d.issue_date ?? "" }
        : {}
  );
  const [busy, setBusy] = useState(false);
  const media = fileUrl(m.media_url);

  async function resolve(action: "approve" | "reject") {
    setBusy(true);
    const fields = { ...f };
    if (fields.amount !== undefined) fields.amount = Number(fields.amount);
    if (fields.gst === "") fields.gst = null;
    else if (fields.gst !== undefined) fields.gst = Number(fields.gst);
    for (const k of ["date", "expiry_date", "issue_date", "province"]) if (fields[k] === "") fields[k] = null;
    await api(`/review/${m.id}`, { method: "POST", json: { action, fields } });
    setBusy(false);
    onDone();
  }

  const input = (k: string, label: string, type = "text") => (
    <div>
      <label className="label">{label}</label>
      <input type={type} className="input" value={f[k] ?? ""} onChange={(ev) => setF({ ...f, [k]: ev.target.value })} />
    </div>
  );

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <div className="card overflow-hidden">
        {media && m.media_mime?.startsWith("image/") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={media} alt="Upload" className="max-h-[70vh] w-full object-contain bg-ink/5" />
        ) : media ? (
          <a href={media} target="_blank" rel="noreferrer" className="block p-6 font-semibold text-cobalt-600">Open {m.media_mime} →</a>
        ) : (
          <div className="p-6 text-ink-soft">No file.</div>
        )}
        {(m.transcript || m.raw_text) && <p className="border-t border-line p-4 text-sm">“{m.transcript || m.raw_text}”</p>}
        {m.error && <pre className="max-h-40 overflow-auto border-t border-line bg-red-50 p-4 text-xs text-red-800">{m.error}</pre>}
      </div>
      <div className="card p-6">
        <p className="text-sm font-semibold text-ink-soft">{m.company_name}</p>
        <h2 className="text-xl font-bold capitalize">{m.kind} · confidence {m.result?.confidence != null ? Math.round(m.result.confidence * 100) + "%" : "—"}</h2>
        <div className="mt-5 grid grid-cols-2 gap-3">
          {m.kind === "receipt" && (
            <>
              <div className="col-span-2">{input("vendor", "Vendor")}</div>
              {input("date", "Date", "date")}
              {input("amount", "Amount (CAD)")}
              <div>
                <label className="label">Category</label>
                <select className="input" value={f.category} onChange={(ev) => setF({ ...f, category: ev.target.value })}>
                  {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              {input("gst", "GST")}
              {input("province", "Province")}
              {f.category === "fuel" && input("litres", "Litres")}
            </>
          )}
          {m.kind === "document" && (
            <>
              <div>
                <label className="label">Type</label>
                <select className="input" value={f.doc_type} onChange={(ev) => setF({ ...f, doc_type: ev.target.value })}>
                  {Object.entries(DOC_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              {input("title", "Title")}
              {input("issue_date", "Issue date", "date")}
              {input("expiry_date", "Expiry date", "date")}
            </>
          )}
          {m.kind === "trip" && m.trip && (
            <div className="col-span-2 text-sm">
              <p className="font-semibold">{m.trip.route_text}</p>
              <p className="mt-2">{m.trip.legs.map((l) => `${l.jurisdiction} ${l.km} km`).join(" · ")} = {m.trip.total_km} km</p>
            </div>
          )}
          {m.kind === "receipt" && e && <p className="col-span-2 text-sm text-ink-soft">Was: {e.vendor} · {money(e.amount)}</p>}
        </div>
        <div className="mt-6 flex gap-2">
          <button className="btn-primary flex-1" disabled={busy} onClick={() => resolve("approve")}>Approve</button>
          <button className="btn-ghost" disabled={busy} onClick={() => resolve("reject")}>Reject</button>
        </div>
      </div>
    </div>
  );
}

function IftaItem({ item, onDone }: { item: Queue["ifta"][number]; onDone: () => void }) {
  const t = item.totals || {};
  return (
    <div className="card p-4">
      <p className="text-sm font-bold">{item.company_name} · Q{item.quarter} {item.year}</p>
      <p className="mt-1 text-sm text-ink-soft">{t.total_km?.toLocaleString()} km · {t.total_litres?.toLocaleString()} L · net {money(t.net_tax_total)}</p>
      {t.gaps?.length > 0 && <p className="mt-1 text-xs text-amber-700">{t.gaps.length} gap(s) flagged</p>}
      <button className="btn-primary mt-3 w-full py-2 text-sm" onClick={async () => { await api(`/review/ifta/${item.id}`, { method: "POST" }); onDone(); }}>Mark reviewed</button>
    </div>
  );
}
