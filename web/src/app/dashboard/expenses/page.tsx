/* eslint-disable @next/next/no-img-element */
"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Icon, Spinner, StatusChip, fmtDate, money } from "@/components/ui";
import { api, download, fileUrl, type Expense, type Truck } from "@/lib/api";
import { useSession } from "@/lib/session";
import { CATEGORY_LABEL } from "@/lib/i18n";

const PROVINCES = ["AB", "BC", "SK", "MB", "ON", "QC", "MT", "ND", "WA", "ID", "OTHER"];

/** Colours for the category split. Fuel gets the brand yellow; it is almost always the biggest. */
const CAT_COLOR: Record<string, string> = {
  fuel: "#EFE33A", def: "#BFD84A", repairs_maintenance: "#5B8CFF", tires: "#8FB0FF", insurance: "#C084FC",
  licences_permits: "#F0A35E", tolls_scales: "#F472B6", meals: "#34D399", lodging: "#2DD4BF",
  truck_payment: "#94A3B8", phone: "#A3A3A3", parking: "#FB923C", other: "#6B7280",
};

type Tab = "all" | "confirmed" | "needs_review" | "draft" | "approved" | "rejected";
const TABS: { k: Tab; label: string }[] = [
  { k: "all", label: "All" },
  { k: "confirmed", label: "Waiting for your OK" },
  { k: "needs_review", label: "With our reviewer" },
  { k: "draft", label: "Driver to confirm" },
  { k: "approved", label: "Approved" },
  { k: "rejected", label: "Rejected" },
];

const shiftMonth = (m: string, d: number) => {
  const [y, mo] = m.split("-").map(Number);
  const x = new Date(y, mo - 1 + d, 1);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`;
};
const monthName = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("en-CA", { month: "long", year: "numeric" });

export default function ExpensesPage() {
  return (
    <Suspense fallback={null}>
      <Expenses />
    </Suspense>
  );
}

function Expenses() {
  const { me } = useSession();
  const params = useSearchParams();
  const thisMonth = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [truck, setTruck] = useState(params.get("truck") || "");
  const [tab, setTab] = useState<Tab>("all");
  const [rows, setRows] = useState<Expense[] | null>(null);
  const [open, setOpen] = useState<Expense | null>(null);
  const [err, setErr] = useState("");
  const [bulk, setBulk] = useState(false);
  const trucks = me?.trucks ?? [];
  const truckName = (id: string | null) => (id ? `Truck ${trucks.find((t) => t.id === id)?.unit_no ?? "?"}` : "No truck");

  const load = useCallback(() => {
    setRows(null);
    const q = new URLSearchParams({ month });
    if (truck) q.set("truck_id", truck);
    api<Expense[]>(`/expenses?${q}`).then(setRows).catch((e) => { setErr(e.message); setRows([]); });
  }, [month, truck]);

  useEffect(load, [load]);

  const replace = (u: Expense) => {
    setRows((rs) => rs?.map((r) => (r.id === u.id ? u : r)) ?? null);
    setOpen((o) => (o?.id === u.id ? u : o));
  };

  async function act(e: Expense, action: "approve" | "reject") {
    setErr("");
    try {
      replace(await api<Expense>(`/expenses/${e.id}/${action}`, { method: "POST" }));
    } catch (x: any) {
      setErr(x.message);
    }
  }

  async function approveAll() {
    setBulk(true);
    for (const r of rows?.filter((r) => r.status === "confirmed") ?? []) await act(r, "approve");
    setBulk(false);
  }

  const live = useMemo(() => (rows ?? []).filter((r) => r.status !== "rejected"), [rows]);
  const total = live.reduce((a, r) => a + r.amount, 0);
  const gst = live.reduce((a, r) => a + (r.gst || 0), 0);
  const count = (k: Tab) => (k === "all" ? rows?.length ?? 0 : rows?.filter((r) => r.status === k).length ?? 0);
  const ready = count("confirmed");
  const review = count("needs_review");
  const shown = (rows ?? []).filter((r) => tab === "all" || r.status === tab);

  const split = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of live) m.set(r.category, (m.get(r.category) || 0) + r.amount);
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [live]);

  return (
    <div>
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] font-bold uppercase tracking-[0.08em] text-hivis">Receipts</p>
          <h1 className="mt-1 font-display text-[2.6rem] font-extrabold leading-none tracking-[-0.05em] sm:text-[3.2rem]">Expenses</h1>
          <p className="mt-2 max-w-lg text-[16px] text-white/55">Every receipt your drivers sent, read and sorted by truck. <span className="text-white">Approve what is right, fix what is off.</span></p>
        </div>
        <button className="flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-sm font-bold text-white/85 transition hover:bg-white/10" onClick={() => download(`/reports/accountant.csv?month=${month}`, `haulkit-${month}.csv`)}>
          <Icon.Doc className="h-4 w-4" /> Accountant CSV
        </button>
      </div>

      {/* Month + trucks */}
      <div className="mt-7 flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-full bg-white/[0.06] p-1">
          <button aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))} className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-white/70 hover:bg-white/10">‹</button>
          <span className="min-w-[9.5rem] text-center text-sm font-bold">{monthName(month)}</span>
          <button aria-label="Next month" disabled={month >= thisMonth} onClick={() => setMonth(shiftMonth(month, 1))} className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-white/70 hover:bg-white/10 disabled:opacity-25">›</button>
        </div>
        <div className="flex gap-1.5 overflow-x-auto">
          {[{ id: "", unit_no: "All trucks" } as Truck, ...trucks].map((t) => (
            <button key={t.id || "all"} onClick={() => setTruck(t.id)} className={`flex-none rounded-full px-3.5 py-2 text-sm font-bold transition ${truck === t.id ? "bg-white text-[#0F1115]" : "bg-white/[0.06] text-white/65 hover:bg-white/10"}`}>
              {t.id ? `Truck ${t.unit_no}` : t.unit_no}
            </button>
          ))}
        </div>
      </div>

      {/* KPI tiles */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="col-span-2 rounded-[1.5rem] bg-[#1947df] bg-[radial-gradient(ellipse_at_90%_10%,rgba(120,160,255,0.55),transparent_60%)] p-5 lg:col-span-1">
          <p className="text-xs font-bold uppercase tracking-wider text-white/70">Spent</p>
          <p className="mt-2 font-display text-[2.3rem] font-extrabold leading-none tabular-nums tracking-tight">{money(total)}</p>
          <p className="mt-2 text-sm text-white/70">{live.length} receipts</p>
        </div>
        <Kpi label="GST to claim back" value={money(gst)} sub="Input tax credits" />
        <Kpi label="Waiting for your OK" value={String(ready)} sub={ready ? "Driver confirmed these" : "All caught up"} accent={ready > 0}>
          {ready > 0 && (
            <button onClick={approveAll} disabled={bulk} className="mt-3 flex items-center gap-1.5 rounded-full bg-hivis px-3.5 py-1.5 text-[13px] font-extrabold text-[#0F1115] disabled:opacity-60">
              {bulk ? <Spinner className="h-3.5 w-3.5" /> : <Icon.Check className="h-3.5 w-3.5" />} Approve all {ready}
            </button>
          )}
        </Kpi>
        <Kpi label="With our reviewer" value={String(review)} sub={review ? "A person is checking these" : "Nothing flagged"} />
      </div>

      {/* Category split */}
      {split.length > 0 && total > 0 && (
        <div className="mt-3 rounded-[1.5rem] border border-white/[0.07] bg-white/[0.03] p-5">
          <div className="flex items-baseline justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-white/45">Where the money went</p>
            <p className="text-sm text-white/45">{monthName(month)}</p>
          </div>
          <div className="mt-4 flex h-3 gap-[3px] overflow-hidden rounded-full">
            {split.map(([c, v]) => <span key={c} title={`${CATEGORY_LABEL[c] || c} ${money(v)}`} style={{ width: `${(v / total) * 100}%`, background: CAT_COLOR[c] || "#6B7280" }} className="h-full min-w-[4px]" />)}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2.5">
            {split.map(([c, v]) => (
              <div key={c} className="flex items-center gap-2 text-sm">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: CAT_COLOR[c] || "#6B7280" }} />
                <span className="text-white/65">{CATEGORY_LABEL[c] || c}</span>
                <span className="font-bold tabular-nums">{money(v)}</span>
                <span className="tabular-nums text-white/35">{Math.round((v / total) * 100)}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Status tabs */}
      <div className="mt-8 flex gap-1 overflow-x-auto border-b border-white/[0.08]">
        {TABS.map((x) => (
          <button key={x.k} onClick={() => setTab(x.k)} className={`-mb-px flex flex-none items-center gap-2 border-b-2 px-3 pb-3 pt-1 text-sm font-bold transition ${tab === x.k ? "border-hivis text-white" : "border-transparent text-white/45 hover:text-white/80"}`}>
            {x.label}
            <span className={`rounded-full px-1.5 text-xs tabular-nums ${tab === x.k ? "bg-hivis text-[#0F1115]" : "bg-white/[0.08] text-white/50"}`}>{count(x.k)}</span>
          </button>
        ))}
      </div>
      {err && <p className="mt-4 rounded-xl bg-red-500/15 px-4 py-3 text-sm font-medium text-red-200">{err}</p>}

      {/* Rows */}
      <div className="mt-3">
        {!rows ? (
          <div className="flex justify-center p-12 text-hivis"><Spinner /></div>
        ) : shown.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-white/10 px-5 py-12 text-center text-sm text-white/45">Nothing here for {monthName(month)}.</p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {shown.map((r) => <Row key={r.id} r={r} truck={truckName(r.truck_id)} onOpen={() => setOpen(r)} onApprove={() => act(r, "approve")} />)}
          </div>
        )}
      </div>

      {open && <Drawer e={open} trucks={trucks} truck={truckName(open.truck_id)} onClose={() => setOpen(null)} onSaved={replace} onAct={(a) => act(open, a)} />}
    </div>
  );
}

function Kpi({ label, value, sub, accent, children }: { label: string; value: string; sub: string; accent?: boolean; children?: React.ReactNode }) {
  return (
    <div className={`rounded-[1.5rem] border p-5 ${accent ? "border-hivis/40 bg-hivis/[0.06]" : "border-white/[0.07] bg-white/[0.03]"}`}>
      <p className="text-xs font-bold uppercase tracking-wider text-white/45">{label}</p>
      <p className="mt-2 font-display text-[2rem] font-extrabold leading-none tabular-nums tracking-tight">{value}</p>
      <p className="mt-2 text-sm text-white/45">{sub}</p>
      {children}
    </div>
  );
}

function Thumb({ e, className }: { e: Expense; className: string }) {
  const src = e.media_url && e.media_mime?.startsWith("image/") ? fileUrl(e.media_url) : null;
  if (src) return <img src={src} alt="" className={`${className} flex-none rounded-xl bg-black/40 object-cover`} />;
  return (
    <div className={`${className} flex flex-none items-center justify-center rounded-xl bg-white/[0.06] text-white/40`}>
      {e.source === "audio" ? <Icon.Mic className="h-5 w-5" /> : e.source === "text" ? <Icon.Keyboard className="h-5 w-5" /> : <Icon.Receipt className="h-5 w-5" />}
    </div>
  );
}

function Row({ r, truck, onOpen, onApprove }: { r: Expense; truck: string; onOpen: () => void; onApprove: () => void }) {
  const rejected = r.status === "rejected";
  return (
    <div onClick={onOpen} className={`group flex cursor-pointer items-center gap-4 rounded-xl px-1 py-3.5 transition hover:bg-white/[0.03] sm:px-3 ${rejected ? "opacity-45" : ""}`}>
      <Thumb e={r} className="h-12 w-12" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className={`truncate font-bold ${rejected ? "line-through" : ""}`}>{r.vendor || CATEGORY_LABEL[r.category] || "Receipt"}</p>
          <span className="hidden flex-none items-center gap-1.5 rounded-full bg-white/[0.06] px-2 py-0.5 text-xs font-semibold text-white/60 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: CAT_COLOR[r.category] || "#6B7280" }} />
            {CATEGORY_LABEL[r.category] || r.category}
          </span>
        </div>
        <p className="mt-0.5 truncate text-sm text-white/45">{[fmtDate(r.date), truck, r.province, r.litres ? `${r.litres} L` : null].filter(Boolean).join(" · ")}</p>
        {r.status === "needs_review" && r.review_reason && <p className="mt-1 truncate text-xs font-medium text-orange-300">{r.review_reason}</p>}
      </div>
      <div className="hidden sm:block"><StatusChip status={r.status} /></div>
      <p className={`w-24 flex-none text-right font-bold tabular-nums ${rejected ? "line-through" : ""}`}>{money(r.amount)}</p>
      <div className="hidden w-24 flex-none justify-end md:flex">
        {r.status === "confirmed" && (
          <button onClick={(ev) => { ev.stopPropagation(); onApprove(); }} className="rounded-full bg-white px-3.5 py-1.5 text-[13px] font-extrabold text-[#0F1115] transition hover:bg-hivis">Approve</button>
        )}
        {r.status === "approved" && <Icon.Check className="h-5 w-5 text-emerald-400" />}
      </div>
    </div>
  );
}

const SOURCE_LABEL: Record<string, string> = { manual: "Added by hand", audio: "Sent by voice", text: "Typed in", image: "Photo from driver", file: "Uploaded file" };

/** Side drawer (bottom sheet on phones): the photo next to everything read from it, editable. */
function Drawer({ e, trucks, truck, onClose, onSaved, onAct }: { e: Expense; trucks: Truck[]; truck: string; onClose: () => void; onSaved: (x: Expense) => void; onAct: (a: "approve" | "reject") => Promise<void> }) {
  const fromExpense = (x: Expense) => ({ date: x.date || "", vendor: x.vendor || "", category: x.category, amount: String(x.amount), gst: x.gst != null ? String(x.gst) : "", province: x.province || "", truck_id: x.truck_id || "", litres: x.litres != null ? String(x.litres) : "" });
  const [f, setF] = useState(() => fromExpense(e));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => setF(fromExpense(e)), [e]);
  useEffect(() => {
    const k = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const set = (k: keyof typeof f) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: ev.target.value });
  const dirty = JSON.stringify(f) !== JSON.stringify(fromExpense(e));
  const photo = e.media_url && e.media_mime?.startsWith("image/") ? fileUrl(e.media_url) : null;
  const done = e.status === "approved" || e.status === "rejected";

  async function save() {
    setBusy(true);
    setErr("");
    const body: any = { date: f.date || null, vendor: f.vendor, category: f.category, amount: Number(f.amount), gst: f.gst ? Number(f.gst) : null, province: f.province || null, truck_id: f.truck_id || null };
    if (f.category === "fuel" && f.litres) body.litres = Number(f.litres);
    try {
      onSaved(await api<Expense>(`/expenses/${e.id}`, { method: "PATCH", json: body }));
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }

  async function run(a: "approve" | "reject") {
    setBusy(true);
    if (dirty && a === "approve") await save();
    await onAct(a);
    setBusy(false);
  }

  const field = "w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[15px] text-white outline-none transition focus:border-hivis/60 focus:bg-white/[0.07]";
  const lbl = "mb-1.5 block text-xs font-bold uppercase tracking-wider text-white/40";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end bg-black/60 backdrop-blur-sm md:items-stretch" onClick={onClose}>
      <div onClick={(ev) => ev.stopPropagation()} className="flex max-h-[92dvh] w-full animate-rise flex-col overflow-hidden rounded-t-[2rem] border border-white/10 bg-[#15171C] text-white md:max-h-none md:w-[30rem] md:rounded-none md:rounded-l-[2rem]">
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-6 py-4">
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">{e.vendor || "Receipt"}</p>
            <p className="text-sm text-white/45">{truck} · {SOURCE_LABEL[e.source || "manual"] || "From driver"}</p>
          </div>
          <div className="flex flex-none items-center gap-3">
            <StatusChip status={e.status} />
            <button aria-label="Close" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-xl leading-none text-white/70 hover:bg-white/10">×</button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {photo ? (
            <a href={photo} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl bg-black/40">
              <img src={photo} alt="Receipt photo" className="max-h-[38dvh] w-full object-contain" />
            </a>
          ) : (
            <div className="flex h-24 items-center justify-center gap-2 rounded-2xl border border-dashed border-white/10 text-sm text-white/40"><Icon.Receipt className="h-5 w-5" /> No photo for this one</div>
          )}

          {e.status === "needs_review" && (
            <div className="mt-4 rounded-xl bg-orange-500/15 px-4 py-3 text-sm text-orange-100">
              <p className="font-bold">Our reviewer is checking this</p>
              {e.review_reason && <p className="mt-0.5 text-orange-200/80">{e.review_reason}</p>}
            </div>
          )}

          <p className="mt-5 font-display text-[2.6rem] font-extrabold leading-none tabular-nums tracking-tight">{money(Number(f.amount) || 0)}</p>
          {e.confidence != null && <p className="mt-1.5 text-sm text-white/40">Read with {Math.round(e.confidence * 100)}% confidence</p>}

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="col-span-2"><label className={lbl}>Vendor</label><input className={field} value={f.vendor} onChange={set("vendor")} /></div>
            <div><label className={lbl}>Date</label><input type="date" className={field} value={f.date} onChange={set("date")} /></div>
            <div><label className={lbl}>Amount (CAD)</label><input inputMode="decimal" className={field} value={f.amount} onChange={set("amount")} /></div>
            <div>
              <label className={lbl}>Category</label>
              <select className={field} value={f.category} onChange={set("category")}>
                {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div><label className={lbl}>GST</label><input inputMode="decimal" className={field} value={f.gst} onChange={set("gst")} /></div>
            <div>
              <label className={lbl}>Province / state</label>
              <select className={field} value={f.province} onChange={set("province")}>
                <option value="">—</option>
                {PROVINCES.map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label className={lbl}>Truck</label>
              <select className={field} value={f.truck_id} onChange={set("truck_id")}>
                <option value="">No truck</option>
                {trucks.map((t) => <option key={t.id} value={t.id}>Truck {t.unit_no}</option>)}
              </select>
            </div>
            {f.category === "fuel" && <div><label className={lbl}>Litres</label><input inputMode="decimal" className={field} value={f.litres} onChange={set("litres")} /></div>}
          </div>
          {err && <p className="mt-4 rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-200">{err}</p>}
        </div>

        <div className="flex items-center gap-2 border-t border-white/[0.07] px-6 py-4">
          {e.status !== "rejected" && <button disabled={busy} onClick={() => run("reject")} className="rounded-full px-3 py-2.5 text-sm font-bold text-red-300 hover:bg-red-500/10 disabled:opacity-50">Reject</button>}
          <div className="ml-auto flex gap-2">
            {dirty && <button disabled={busy} onClick={save} className="rounded-full border border-white/15 px-4 py-2.5 text-sm font-bold hover:bg-white/10 disabled:opacity-50">Save changes</button>}
            {!done && (
              <button disabled={busy || e.status === "needs_review"} title={e.status === "needs_review" ? "Wait for the reviewer to finish" : undefined} onClick={() => run("approve")} className="flex items-center gap-1.5 rounded-full bg-hivis px-5 py-2.5 text-sm font-extrabold text-[#0F1115] disabled:opacity-40">
                {busy ? <Spinner className="h-4 w-4" /> : <Icon.Check className="h-4 w-4" />} Approve
              </button>
            )}
            {done && !dirty && <button onClick={onClose} className="rounded-full bg-white px-5 py-2.5 text-sm font-extrabold text-[#0F1115]">Done</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
