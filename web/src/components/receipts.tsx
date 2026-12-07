/* eslint-disable @next/next/no-img-element */
"use client";

import { Icon, StatusChip, money } from "@/components/ui";
import { fileUrl, type Lang, type Message } from "@/lib/api";
import { CATEGORY_LABEL, DOC_LABEL, t } from "@/lib/i18n";

/** What a driver upload turned into, in display form. */
export function summarize(m: Message, lang: Lang) {
  const r = m.result;
  let title = m.raw_text || m.transcript || (m.type === "audio" ? t(lang, "voice") : "Upload");
  let sub = "";
  let amount: number | null = null;
  if (m.kind === "receipt" && r?.receipt) {
    title = r.receipt.vendor || CATEGORY_LABEL[r.receipt.category] || "Receipt";
    sub = [CATEGORY_LABEL[r.receipt.category] || r.receipt.category, r.receipt.litres ? `${r.receipt.litres} L` : null, r.receipt.province].filter(Boolean).join(" · ");
    amount = r.receipt.amount;
  } else if (m.kind === "trip" && r?.trip) {
    title = r.trip.route_text || t(lang, "trips");
    sub = `${r.trip.legs.reduce((a, l) => a + l.km, 0).toLocaleString()} km · ${r.trip.legs.map((l) => l.jurisdiction).join(", ")}`;
  } else if (m.kind === "document" && r?.document) {
    title = DOC_LABEL[r.document.doc_type] || "Document";
    sub = r.document.expiry_date ? `${t(lang, "expires")} ${r.document.expiry_date}` : "";
  }
  const thumb = m.media_url && m.media_mime?.startsWith("image/") ? fileUrl(m.media_url) : null;
  const icon = m.kind === "trip" ? Icon.Map : m.kind === "document" ? Icon.Doc : m.type === "audio" ? Icon.Mic : m.type === "text" ? Icon.Keyboard : Icon.Receipt;
  return { title, sub, amount, thumb, icon };
}

/** Status words from the driver's point of view (the owner sees "Awaiting driver" for the same state). */
export const DRIVER_STATUS: Record<string, string> = {
  needs_confirm: "Tap Yes", confirmed: "Saved", needs_review: "Being checked", queued: "Sending", processing: "Reading", failed: "Didn't go through",
};

export const msgDate =(m: Message) => new Date(m.created_at.endsWith("Z") ? m.created_at : m.created_at + "Z");

export function dayLabel(d: Date, lang: Lang) {
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return t(lang, "today");
  if (d.toDateString() === y.toDateString()) return t(lang, "yesterday");
  return d.toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" });
}

/** Small square: the receipt photo when there is one, otherwise an icon for what it was. */
export function Thumb({ src, icon: I, className = "h-12 w-12" }: { src: string | null; icon: (p: { className?: string }) => JSX.Element; className?: string }) {
  return src ? (
    <img src={src} alt="" className={`${className} flex-none rounded-xl object-cover ring-1 ring-white/10`} loading="lazy" />
  ) : (
    <span className={`${className} flex flex-none items-center justify-center rounded-xl bg-white/[0.06] text-white/70`}><I className="h-5 w-5" /></span>
  );
}

export function MessageRow({ m, lang, onClick }: { m: Message; lang: Lang; onClick?: () => void }) {
  const s = summarize(m, lang);
  const time = msgDate(m).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" });
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl bg-white/[0.04] p-3 text-left transition hover:bg-white/[0.07] active:scale-[0.99]">
      <Thumb src={s.thumb} icon={s.icon} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold">{s.title}</p>
        <p className="truncate text-[13px] text-white/45">{[s.sub, time].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="flex flex-none flex-col items-end gap-1">
        {s.amount != null && <span className="text-[15px] font-bold tabular-nums">{money(s.amount)}</span>}
        <StatusChip status={m.status} label={DRIVER_STATUS[m.status]} />
      </div>
    </button>
  );
}
