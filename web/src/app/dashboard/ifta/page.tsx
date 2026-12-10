"use client";

import { useCallback, useEffect, useState } from "react";
import { Empty, Spinner, StatusChip, fmtDate, money } from "@/components/ui";
import { api, download, type Trip } from "@/lib/api";
import { useSession } from "@/lib/session";

interface Draft {
  year: number; quarter: number; period: [string, string]; due_date: string; status: string; filed_at: string | null;
  total_km: number; total_litres: number; km_per_litre: number; net_tax_total: number | null; rates_loaded: boolean; gaps: string[]; rates_note: string;
  rows: { jurisdiction: string; km: number; litres_used: number; litres_bought: number; rate: number | null; rate_changed?: boolean; net_tax: number | null }[];
}

const NAMES: Record<string, string> = { AB: "Alberta", BC: "British Columbia", SK: "Saskatchewan", MB: "Manitoba", ON: "Ontario", QC: "Quebec", MT: "Montana", ND: "North Dakota", WA: "Washington", ID: "Idaho" };

export default function Ifta() {
  const { me } = useSession();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [q, setQ] = useState(Math.floor(now.getMonth() / 3) + 1);
  const [d, setD] = useState<Draft | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [err, setErr] = useState("");
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);

  const load = useCallback(() => {
    setD(null);
    api<Draft>(`/ifta/${year}/${q}`).then(setD).catch((e) => setErr(e.message));
    api<Trip[]>("/trips").then(setTrips).catch(() => {});
  }, [year, q]);
  useEffect(load, [load]);

  async function action(path: string) {
    setErr("");
    try {
      await api(`/ifta/${year}/${q}/${path}`, { method: "POST" });
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  const quarters = [-3, -2, -1, 0].map((o) => {
    const idx = year * 4 + (q - 1) + o;
    return { y: Math.floor(idx / 4), q: (idx % 4) + 1 };
  });
  const [ps, pe] = d?.period ?? ["", ""];
  const qTrips = trips.filter((t) => t.date && t.date >= ps && t.date <= pe);
  const truckName = (id: string | null) => (id ? `Truck ${me?.trucks.find((t) => t.id === id)?.unit_no ?? "?"}` : "—");

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-4xl sm:text-5xl">IFTA</h1>
          <p className="mt-1 text-ink-soft">Kilometres and fuel by province, built from your trips and fuel slips.</p>
        </div>
        <div className="flex gap-1 rounded-full border border-white/10 bg-white/5 p-1">
          {quarters.map((x) => (
            <button key={`${x.y}${x.q}`} onClick={() => { setYear(x.y); setQ(x.q); }} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${x.y === year && x.q === q ? "bg-cobalt-600 text-white" : "text-ink-soft"}`}>
              Q{x.q} {String(x.y).slice(2)}
            </button>
          ))}
        </div>
      </div>
      {err && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{err}</p>}

      {!d ? (
        <div className="flex justify-center pt-20 text-cobalt-600"><Spinner className="h-8 w-8" /></div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-4">
            <Stat label="Status"><StatusChip status={d.status} label={d.status === "draft" ? "Draft" : undefined} /></Stat>
            <Stat label="Due">{fmtDate(d.due_date)}</Stat>
            <Stat label="Total km">{d.total_km.toLocaleString()}</Stat>
            <Stat label="Fleet km per litre">{d.km_per_litre ? d.km_per_litre.toFixed(2) : "—"}</Stat>
          </div>

          {d.gaps.length > 0 && (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <p className="font-bold text-amber-900">Fix before filing</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">{d.gaps.map((g) => <li key={g}>{g}</li>)}</ul>
            </div>
          )}

          {!d.rates_loaded && (
            <div className="mt-4 rounded-2xl border border-cobalt-200 bg-cobalt-50 p-5 text-sm text-cobalt-900">
              <p className="font-bold">Preview: tax amounts come later</p>
              <p className="mt-1">IFTA hasn't published this quarter's tax rates yet. Your km and litres by province are ready; we add the dollar amounts once the official rates are out.</p>
            </div>
          )}

          <section className="card mt-4 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
              <h2 className="font-bold">Q{d.quarter} {d.year} draft · {fmtDate(d.period[0])} – {fmtDate(d.period[1])}</h2>
              <div className="flex flex-wrap gap-2">
                <button className="btn-ghost py-2 text-sm" onClick={() => download(`/ifta/${year}/${q}/csv`, `ifta-${year}-Q${q}.csv`)}>Download CSV</button>
                {d.status === "draft" && <button className="btn-primary py-2 text-sm" onClick={() => action("request-review")}>Send for review</button>}
                {d.status === "reviewed" && <button className="btn-primary py-2 text-sm" onClick={() => action("approve")}>Approve draft</button>}
                {d.status === "approved" && <button className="btn-primary py-2 text-sm" onClick={() => action("filed")}>I filed it in TRACS</button>}
              </div>
            </div>
            {d.rows.length === 0 ? (
              <div className="p-6"><Empty>No trips or fuel this quarter yet.</Empty></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="bg-mist text-left text-xs uppercase tracking-wider text-ink-faint">
                    <tr>
                      <th className="px-6 py-3 font-semibold">Jurisdiction</th>
                      <th className="px-4 py-3 text-right font-semibold">km</th>
                      <th className="px-4 py-3 text-right font-semibold">Litres used</th>
                      <th className="px-4 py-3 text-right font-semibold">Litres bought</th>
                      <th className="px-4 py-3 text-right font-semibold">Rate $/L</th>
                      <th className="px-6 py-3 text-right font-semibold">Net tax</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line tabular-nums">
                    {d.rows.map((r) => (
                      <tr key={r.jurisdiction}>
                        <td className="px-6 py-3 font-semibold">{NAMES[r.jurisdiction] || r.jurisdiction}</td>
                        <td className="px-4 py-3 text-right">{r.km.toLocaleString()}</td>
                        <td className="px-4 py-3 text-right">{r.litres_used.toLocaleString()}</td>
                        <td className="px-4 py-3 text-right">{r.litres_bought.toLocaleString()}</td>
                        <td className="px-4 py-3 text-right">{r.rate === null ? "—" : r.rate.toFixed(4)}{r.rate_changed && <span title="Rate changed during the quarter; each trip uses the rate on its date" className="ml-1 text-amber-700">*</span>}</td>
                        <td className={`px-6 py-3 text-right font-semibold ${r.net_tax && r.net_tax < 0 ? "text-emerald-700" : ""}`}>{r.net_tax === null ? "—" : money(r.net_tax)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-line bg-mist font-bold tabular-nums">
                    <tr>
                      <td className="px-6 py-3">Total</td>
                      <td className="px-4 py-3 text-right">{d.total_km.toLocaleString()}</td>
                      <td className="px-4 py-3" />
                      <td className="px-4 py-3 text-right">{d.total_litres.toLocaleString()}</td>
                      <td className="px-4 py-3" />
                      <td className="px-6 py-3 text-right">{d.net_tax_total === null ? "—" : money(d.net_tax_total)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            <p className="border-t border-line px-6 py-3 text-xs text-ink-faint">{d.rates_note}{d.rates_loaded && " Negative net tax is a credit."}</p>
          </section>

          <section className="card mt-6 p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">Trips this quarter</h2>
              <div className="flex gap-4">
                <button className="text-sm font-semibold text-cobalt-600" onClick={() => setImporting(true)}>Import from ELD</button>
                <button className="text-sm font-semibold text-cobalt-600" onClick={() => setAdding(true)}>+ Add trip</button>
              </div>
            </div>
            <div className="mt-4 divide-y divide-line">
              {qTrips.length === 0 && <Empty>Drivers can log trips by voice: “Edmonton to Regina and back, 1,560 km”. Or import your ELD’s IFTA mileage report.</Empty>}
              {Array.from(new Set(qTrips.map((t) => t.source).filter(Boolean))).map((src) => {
                const ts = qTrips.filter((t) => t.source === src);
                return (
                  <div key={src} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-[12rem] flex-1">
                      <p className="font-semibold">ELD import · {ts.length} day{ts.length === 1 ? "" : "s"}</p>
                      <p className="text-sm text-ink-soft">{ts[0].route_text?.replace(/, unit .*/, "")} · {Math.round(ts.reduce((a, t) => a + t.total_km, 0)).toLocaleString()} km</p>
                    </div>
                    <button className="text-sm font-semibold text-red-700" onClick={async () => {
                      if (!confirm("Remove every trip from this ELD import?")) return;
                      try { await api(`/trips/import/${encodeURIComponent(src!)}`, { method: "DELETE" }); load(); } catch (e: any) { setErr(e.message); }
                    }}>Undo import</button>
                  </div>
                );
              })}
              {qTrips.filter((t) => !t.source).map((t) => (
                <div key={t.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-[12rem] flex-1">
                    <p className="font-semibold">{t.route_text || "Trip"}</p>
                    <p className="text-sm text-ink-soft">{fmtDate(t.date)} · {truckName(t.truck_id)}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">{t.legs.map((l) => <span key={l.jurisdiction} className="chip bg-mist text-ink">{l.jurisdiction} {l.km.toLocaleString()}</span>)}</div>
                  <StatusChip status={t.status} />
                </div>
              ))}
            </div>
          </section>
          {importing && <ImportEld quarterEnd={pe} onClose={() => setImporting(false)} onSaved={() => { setImporting(false); load(); }} />}
          {adding && <AddTrip trucks={me?.trucks ?? []} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
        </>
      )}
    </div>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="card p-5">
      <p className="text-sm font-semibold text-ink-soft">{label}</p>
      <div className="mt-2 text-2xl font-bold tracking-tight">{children}</div>
    </div>
  );
}

function AddTrip({ trucks, onClose, onSaved }: { trucks: { id: string; unit_no: string }[]; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [truck, setTruck] = useState(trucks[0]?.id || "");
  const [route, setRoute] = useState("");
  const [legs, setLegs] = useState([{ jurisdiction: "AB", km: "" }]);
  const [err, setErr] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/trips", { method: "POST", json: { date, truck_id: truck || null, route_text: route, legs: legs.filter((l) => l.km).map((l) => ({ jurisdiction: l.jurisdiction, km: Number(l.km) })) } });
      onSaved();
    } catch (x: any) {
      setErr(x.message);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-t-3xl border border-white/10 bg-[#15171C] p-6 text-white sm:rounded-3xl">
        <h2 className="text-xl font-bold">Add trip</h2>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div><label className="label">Date</label><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div>
            <label className="label">Truck</label>
            <select className="input" value={truck} onChange={(e) => setTruck(e.target.value)}>{trucks.map((t) => <option key={t.id} value={t.id}>Truck {t.unit_no}</option>)}</select>
          </div>
          <div className="col-span-2"><label className="label">Route</label><input className="input" placeholder="Edmonton → Regina and back" value={route} onChange={(e) => setRoute(e.target.value)} /></div>
        </div>
        <p className="label mt-4">Kilometres by province / state</p>
        <div className="space-y-2">
          {legs.map((l, i) => (
            <div key={i} className="flex gap-2">
              <input className="input w-24 uppercase" maxLength={5} value={l.jurisdiction} onChange={(e) => setLegs(legs.map((x, j) => (j === i ? { ...x, jurisdiction: e.target.value.toUpperCase() } : x)))} />
              <input className="input" inputMode="decimal" placeholder="km" value={l.km} onChange={(e) => setLegs(legs.map((x, j) => (j === i ? { ...x, km: e.target.value } : x)))} />
            </div>
          ))}
        </div>
        <button type="button" className="mt-2 text-sm font-semibold text-cobalt-600" onClick={() => setLegs([...legs, { jurisdiction: "", km: "" }])}>+ Add province</button>
        {err && <p className="mt-3 text-sm text-red-700">{err}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary">Save trip</button>
        </div>
      </form>
    </div>
  );
}

interface EldPreview {
  header: string[]; mapping: Record<string, number | string | null>; rows: number; total_km: number; first_date: string; last_date: string;
  by_jurisdiction: { jurisdiction: string; km: number }[]; trips: unknown[]; problems: string[]; already_imported: boolean;
}

const ELD_FIELDS: [string, string][] = [["date", "Date"], ["unit", "Truck / unit"], ["jurisdiction", "Province / state"], ["distance", "Distance"]];

function ImportEld({ quarterEnd, onClose, onSaved }: { quarterEnd: string; onClose: () => void; onSaved: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [map, setMap] = useState<Record<string, number | string | null> | null>(null);
  const [p, setP] = useState<EldPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function send(f: File, mapping: Record<string, number | string | null> | null, commit: boolean) {
    const fd = new FormData();
    fd.append("file", f);
    if (mapping) fd.append("mapping", JSON.stringify(mapping));
    if (quarterEnd) fd.append("fallback_date", quarterEnd);
    fd.append("commit", String(commit));
    setBusy(true);
    setErr("");
    try {
      const r = await api<EldPreview>("/trips/import", { method: "POST", body: fd });
      if (commit) return onSaved();
      setP(r);
      setMap(r.mapping);
    } catch (e: any) {
      setErr(e.message);
      if (!commit) setP(null);
    } finally {
      setBusy(false);
    }
  }

  function remap(key: string, value: number | string | null) {
    const m = { ...(map || {}), [key]: value };
    setMap(m);
    if (file) send(file, m, false);
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-white/10 bg-[#15171C] p-6 text-white sm:rounded-3xl">
        <h2 className="text-xl font-bold">Import ELD mileage</h2>
        <p className="mt-1 text-sm text-ink-soft">
          In your ELD (Motive, Samsara, Geotab and others), export the <b>IFTA mileage report</b> as a CSV for the quarter, then pick it here.
          Nothing is saved until you check the totals and press Import.
        </p>
        <label className="btn-ghost mt-4 inline-flex cursor-pointer text-sm">
          {file ? file.name : "Choose CSV file"}
          <input type="file" accept=".csv,text/csv,.txt" className="hidden" onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setFile(f); setMap(null); setP(null);
            send(f, null, false);
          }} />
        </label>
        {busy && <span className="ml-3 inline-flex align-middle text-cobalt-600"><Spinner className="h-5 w-5" /></span>}
        {err && <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{err}</p>}

        {p && map && (
          <>
            <p className="label mt-5">Which column is which</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {ELD_FIELDS.map(([k, label]) => (
                <div key={k}>
                  <label className="text-xs font-semibold text-ink-soft">{label}</label>
                  <select className="input mt-1 py-2 text-sm" value={map[k] === null || map[k] === undefined ? "" : String(map[k])}
                    onChange={(e) => remap(k, e.target.value === "" ? null : Number(e.target.value))}>
                    <option value="">{k === "date" || k === "unit" ? "None" : "Pick…"}</option>
                    {p.header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                  </select>
                </div>
              ))}
              <div>
                <label className="text-xs font-semibold text-ink-soft">Distance in</label>
                <select className="input mt-1 py-2 text-sm" value={String(map.distance_unit || "mi")} onChange={(e) => remap("distance_unit", e.target.value)}>
                  <option value="mi">Miles</option><option value="km">Kilometres</option>
                </select>
              </div>
            </div>

            <div className="mt-5 rounded-2xl bg-mist p-4">
              <p className="font-semibold">{p.total_km.toLocaleString()} km · {p.trips.length} trip day{p.trips.length === 1 ? "" : "s"} · {fmtDate(p.first_date)} – {fmtDate(p.last_date)}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {p.by_jurisdiction.map((j) => <span key={j.jurisdiction} className="chip bg-white/10 text-white">{j.jurisdiction} {j.km.toLocaleString()} km</span>)}
              </div>
              {map.date === null && <p className="mt-2 text-xs text-ink-soft">No date column: the km are filed under {fmtDate(quarterEnd)}, the end of the quarter you are viewing.</p>}
            </div>
            {p.problems.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 rounded-2xl border border-amber-200 bg-amber-50 p-4 pl-8 text-sm text-amber-900">{p.problems.map((x) => <li key={x}>{x}</li>)}</ul>
            )}
            {p.already_imported && <p className="mt-3 text-sm font-semibold text-red-700">This file was already imported. Undo that import first to bring it in again.</p>}
          </>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={!p || busy || p.already_imported} onClick={() => file && send(file, map, true)}>
            {p ? `Import ${p.total_km.toLocaleString()} km` : "Import"}
          </button>
        </div>
      </div>
    </div>
  );
}
