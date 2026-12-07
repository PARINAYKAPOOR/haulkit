/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon, Spinner, StatusChip, money } from "@/components/ui";
import { DRIVER_STATUS, MessageRow, dayLabel, msgDate, summarize } from "@/components/receipts";
import { api, fileUrl, type Lang, type Message } from "@/lib/api";
import { useSession } from "@/lib/session";
import { CATEGORY_LABEL, t } from "@/lib/i18n";

type Filter = "all" | "receipt" | "trip" | "document";

export default function History() {
  const { me, lang } = useSession();
  const [items, setItems] = useState<Message[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<Message | null>(null);

  useEffect(() => {
    api<Message[]>("/messages?limit=100").then(setItems).catch(() => setItems([]));
  }, []);

  const month = new Date().toISOString().slice(0, 7);
  const monthReceipts = (items ?? []).filter((m) => m.kind === "receipt" && m.result?.receipt && msgDate(m).toISOString().slice(0, 7) === month);
  const monthTotal = monthReceipts.reduce((a, m) => a + (m.result?.receipt?.amount || 0), 0);
  const fuelLitres = monthReceipts.reduce((a, m) => a + (m.result?.receipt?.litres || 0), 0);

  const groups = useMemo(() => {
    const out: { label: string; items: Message[] }[] = [];
    for (const m of (items ?? []).filter((x) => filter === "all" || x.kind === filter)) {
      const label = dayLabel(msgDate(m), lang);
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(m);
      else out.push({ label, items: [m] });
    }
    return out;
  }, [items, filter, lang]);

  if (!items) return <div className="flex justify-center pt-16 text-hivis"><Spinner /></div>;

  const count = (k: Filter) => (k === "all" ? items.length : items.filter((m) => m.kind === k).length);
  const filters: { k: Filter; label: string }[] = [
    { k: "all", label: t(lang, "all") },
    { k: "receipt", label: t(lang, "receipts") },
    { k: "trip", label: t(lang, "trips") },
    { k: "document", label: t(lang, "papers") },
  ];

  return (
    <div className="pt-1">
      <h1 className="font-display text-[2.4rem] font-extrabold leading-none tracking-[-0.05em]">{t(lang, "receipts")}</h1>

      {/* Month summary */}
      <div className="mt-5 overflow-hidden rounded-[1.6rem] bg-[#1947df] bg-[radial-gradient(ellipse_at_85%_15%,rgba(120,160,255,0.55),transparent_60%)] p-5 text-white">
        <p className="text-xs font-bold uppercase tracking-wider text-white/70">{t(lang, "thisMonth")}</p>
        <p className="mt-1.5 font-display text-[2.6rem] font-extrabold leading-none tabular-nums tracking-tight">{money(monthTotal)}</p>
        <div className="mt-4 flex flex-wrap gap-2 text-[13px] font-semibold">
          <span className="rounded-full bg-white/15 px-3 py-1">{monthReceipts.length} {t(lang, "receiptsCount")}</span>
          {fuelLitres > 0 && <span className="rounded-full bg-white/15 px-3 py-1">{Math.round(fuelLitres).toLocaleString()} L</span>}
        </div>
      </div>

      {/* Filters */}
      <div className="-mx-1 mt-5 flex gap-2 overflow-x-auto px-1 pb-1">
        {filters.map((f) => (
          <button key={f.k} onClick={() => setFilter(f.k)} className={`flex flex-none items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition ${filter === f.k ? "bg-white text-[#0F1115]" : "bg-white/[0.06] text-white/70 hover:bg-white/10"}`}>
            {f.label}
            <span className={`text-xs tabular-nums ${filter === f.k ? "text-black/40" : "text-white/35"}`}>{count(f.k)}</span>
          </button>
        ))}
      </div>

      {/* Day groups */}
      <div className="mt-4 space-y-6">
        {groups.length === 0 && <p className="rounded-2xl border border-dashed border-white/10 px-5 py-10 text-center text-sm text-white/50">{t(lang, "nothing")}</p>}
        {groups.map((g) => {
          const dayTotal = g.items.reduce((a, m) => a + (m.kind === "receipt" ? m.result?.receipt?.amount || 0 : 0), 0);
          return (
            <section key={g.label}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <p className="text-xs font-bold uppercase tracking-wider text-white/40">{g.label}</p>
                {dayTotal > 0 && <p className="text-sm font-semibold tabular-nums text-white/55">{money(dayTotal)}</p>}
              </div>
              <div className="space-y-2">
                {g.items.map((m) => <MessageRow key={m.id} m={m} lang={lang} onClick={() => setOpen(m)} />)}
              </div>
            </section>
          );
        })}
      </div>

      {open && <DetailSheet m={open} lang={lang} truck={me?.trucks.find((x) => x.id === open.truck_id)?.unit_no} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Bottom sheet with the photo and everything read from it. */
function DetailSheet({ m, lang, truck, onClose }: { m: Message; lang: Lang; truck?: string; onClose: () => void }) {
  const s = summarize(m, lang);
  const rc = m.result?.receipt;
  const trip = m.result?.trip;
  const photo = m.media_url && m.media_mime?.startsWith("image/") ? fileUrl(m.media_url) : null;
  const truckLabel = truck ? `${t(lang, "truck")} ${truck}` : "—";
  const rows: [string, string][] = rc
    ? [
        ["Vendor", rc.vendor || "—"],
        ["Type", CATEGORY_LABEL[rc.category] || rc.category],
        ["Date", rc.date || "—"],
        [t(lang, "gst"), rc.gst != null ? money(rc.gst) : "—"],
        ...(rc.litres != null ? [[t(lang, "litres"), `${rc.litres} L`] as [string, string]] : []),
        [t(lang, "province"), rc.province || "—"],
        [t(lang, "truck"), truckLabel],
      ]
    : trip
      ? [["Route", trip.route_text || "—"], ...trip.legs.map((l) => [l.jurisdiction, `${l.km.toLocaleString()} km`] as [string, string]), [t(lang, "truck"), truckLabel]]
      : [[t(lang, "truck"), truckLabel]];

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="max-h-[90dvh] w-full max-w-md animate-rise overflow-y-auto rounded-t-[2rem] border border-white/10 bg-[#15171C] pb-8 text-white sm:rounded-[2rem]">
        <div className="sticky top-0 z-10 flex justify-center bg-[#15171C] pb-2 pt-3"><span className="h-1.5 w-10 rounded-full bg-white/20" /></div>
        {photo && (
          <div className="px-5">
            <img src={photo} alt="Receipt photo" className="max-h-[42dvh] w-full rounded-2xl bg-black/40 object-contain" />
          </div>
        )}
        <div className="px-5 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-lg font-bold">{s.title}</p>
              <p className="text-sm text-white/45">{msgDate(m).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
            </div>
            <StatusChip status={m.status} label={DRIVER_STATUS[m.status]} />
          </div>
          {s.amount != null && <p className="mt-3 font-display text-[2.6rem] font-extrabold leading-none tabular-nums tracking-tight">{money(s.amount)}</p>}
          {(m.transcript || m.raw_text) && <p className="mt-4 rounded-xl bg-white/[0.05] p-3 text-[15px] italic text-white/75">“{m.transcript || m.raw_text}”</p>}
          <dl className="mt-4 divide-y divide-white/[0.07] rounded-2xl bg-white/[0.04] px-4">
            {rows.map(([k, v], i) => (
              <div key={k + i} className="flex justify-between gap-4 py-3 text-[15px]"><dt className="text-white/50">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>
            ))}
          </dl>
          {m.status === "needs_review" && <p className="mt-3 rounded-xl bg-orange-500/15 px-3.5 py-2.5 text-sm font-medium text-orange-200">{t(lang, "personCheck")}</p>}
          <button onClick={onClose} className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3.5 font-bold text-[#0F1115]"><Icon.Check className="h-5 w-5" /> OK</button>
        </div>
      </div>
    </div>
  );
}
