"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Empty, Spinner, StatusChip, fmtDate, money } from "@/components/ui";
import { api, download, type Expense } from "@/lib/api";
import { useSession } from "@/lib/session";
import { CATEGORY_LABEL } from "@/lib/i18n";

const PROVINCES = ["AB", "BC", "SK", "MB", "ON", "QC", "MT", "ND", "WA", "ID", "OTHER"];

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
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [truck, setTruck] = useState(params.get("truck") || "");
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState<Expense[] | null>(null);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [err, setErr] = useState("");
  const truckName = (id: string | null) => (id ? `Truck ${me?.trucks.find((t) => t.id === id)?.unit_no ?? "?"}` : "Unassigned");

  const load = useCallback(() => {
    const q = new URLSearchParams({ month });
    if (truck) q.set("truck_id", truck);
    if (status) q.set("status", status);
    api<Expense[]>(`/expenses?${q}`).then(setRows).catch((e) => setErr(e.message));
  }, [month, truck, status]);

  useEffect(load, [load]);

  async function act(e: Expense, action: "approve" | "reject") {
    setErr("");
    try {
      const updated = await api<Expense>(`/expenses/${e.id}/${action}`, { method: "POST" });
      setRows((rs) => rs?.map((r) => (r.id === e.id ? updated : r)) ?? null);
    } catch (x: any) {
      setErr(x.message);
    }
  }

  async function approveAll() {
    const ready = rows?.filter((r) => r.status === "confirmed") ?? [];
    for (const r of ready) await act(r, "approve");
  }

  const total = rows?.filter((r) => r.status !== "rejected").reduce((a, r) => a + r.amount, 0) ?? 0;
  const ready = rows?.filter((r) => r.status === "confirmed").length ?? 0;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-4xl sm:text-5xl">Expenses</h1>
          <p className="mt-1 text-ink-soft">Every receipt, by truck. Approve what's right; edit anything that's off.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost text-sm" onClick={() => download(`/reports/accountant.csv?month=${month}`, `haulkit-${month}.csv`)}>Accountant CSV</button>
          {ready > 0 && <button className="btn-primary text-sm" onClick={approveAll}>Approve {ready} confirmed</button>}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <input type="month" className="input w-auto py-2" value={month} onChange={(e) => setMonth(e.target.value)} />
        <select className="input w-auto py-2" value={truck} onChange={(e) => setTruck(e.target.value)}>
          <option value="">All trucks</option>
          {me?.trucks.map((t) => <option key={t.id} value={t.id}>Truck {t.unit_no}</option>)}
        </select>
        <select className="input w-auto py-2" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          <option value="draft">Awaiting driver</option>
          <option value="confirmed">Confirmed</option>
          <option value="needs_review">In review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
        <div className="ml-auto self-center text-sm text-ink-soft">Total <span className="font-bold text-ink">{money(total)}</span></div>
      </div>
      {err && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{err}</p>}

      <div className="card mt-4 overflow-hidden">
        {!rows ? (
          <div className="flex justify-center p-10 text-cobalt-600"><Spinner /></div>
        ) : rows.length === 0 ? (
          <div className="p-6"><Empty>No expenses for this filter.</Empty></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b border-line bg-mist text-left text-xs uppercase tracking-wider text-ink-faint">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Vendor</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Truck</th>
                  <th className="px-4 py-3 text-right font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === "rejected" ? "text-ink-faint line-through" : ""}>
                    <td className="whitespace-nowrap px-4 py-3">{fmtDate(r.date)}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{r.vendor || "—"}</p>
                      <p className="text-xs text-ink-faint">{[r.province, r.litres ? `${r.litres} L` : null].filter(Boolean).join(" · ")}</p>
                    </td>
                    <td className="px-4 py-3">{CATEGORY_LABEL[r.category] || r.category}</td>
                    <td className="whitespace-nowrap px-4 py-3">{truckName(r.truck_id)}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(r.amount)}</td>
                    <td className="px-4 py-3">
                      <StatusChip status={r.status} />
                      {r.review_reason && r.status === "needs_review" && <p className="mt-1 text-xs text-orange-700">{r.review_reason}</p>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {r.status !== "rejected" && r.status !== "approved" && (
                        <>
                          <button className="font-semibold text-cobalt-600 disabled:text-ink-faint" disabled={r.status === "needs_review"} onClick={() => act(r, "approve")}>Approve</button>
                          <span className="mx-2 text-line">|</span>
                        </>
                      )}
                      <button className="font-semibold text-ink-soft" onClick={() => setEditing(r)}>Edit</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <EditDialog
          e={editing}
          trucks={me?.trucks ?? []}
          onClose={() => setEditing(null)}
          onSaved={(u) => { setRows((rs) => rs?.map((r) => (r.id === u.id ? u : r)) ?? null); setEditing(null); }}
          onReject={() => { act(editing, "reject"); setEditing(null); }}
        />
      )}
    </div>
  );
}

function EditDialog({ e, trucks, onClose, onSaved, onReject }: { e: Expense; trucks: { id: string; unit_no: string }[]; onClose: () => void; onSaved: (x: Expense) => void; onReject: () => void }) {
  const [f, setF] = useState({ date: e.date || "", vendor: e.vendor || "", category: e.category, amount: String(e.amount), gst: e.gst != null ? String(e.gst) : "", province: e.province || "", truck_id: e.truck_id || "", litres: e.litres != null ? String(e.litres) : "" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: ev.target.value });

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    const body: any = { date: f.date || null, vendor: f.vendor, category: f.category, amount: Number(f.amount), gst: f.gst ? Number(f.gst) : null, province: f.province || null, truck_id: f.truck_id || null };
    if (f.category === "fuel" && f.litres) body.litres = Number(f.litres);
    try {
      onSaved(await api<Expense>(`/expenses/${e.id}`, { method: "PATCH", json: body }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <form onSubmit={save} onClick={(ev) => ev.stopPropagation()} className="w-full max-w-lg rounded-t-3xl bg-white p-6 sm:rounded-3xl">
        <h2 className="text-xl font-bold">Edit expense</h2>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="col-span-2"><label className="label">Vendor</label><input className="input" value={f.vendor} onChange={set("vendor")} /></div>
          <div><label className="label">Date</label><input type="date" className="input" value={f.date} onChange={set("date")} /></div>
          <div><label className="label">Amount (CAD)</label><input inputMode="decimal" className="input" value={f.amount} onChange={set("amount")} /></div>
          <div>
            <label className="label">Category</label>
            <select className="input" value={f.category} onChange={set("category")}>
              {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div><label className="label">GST</label><input inputMode="decimal" className="input" value={f.gst} onChange={set("gst")} /></div>
          <div>
            <label className="label">Province / state</label>
            <select className="input" value={f.province} onChange={set("province")}>
              <option value="">—</option>
              {PROVINCES.map((p) => <option key={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Truck</label>
            <select className="input" value={f.truck_id} onChange={set("truck_id")}>
              <option value="">Unassigned</option>
              {trucks.map((t) => <option key={t.id} value={t.id}>Truck {t.unit_no}</option>)}
            </select>
          </div>
          {f.category === "fuel" && <div><label className="label">Litres</label><input inputMode="decimal" className="input" value={f.litres} onChange={set("litres")} /></div>}
        </div>
        <div className="mt-6 flex items-center justify-between gap-3">
          <button type="button" className="text-sm font-semibold text-red-600" onClick={onReject}>Reject expense</button>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn-primary" disabled={busy}>Save</button>
          </div>
        </div>
      </form>
    </div>
  );
}
