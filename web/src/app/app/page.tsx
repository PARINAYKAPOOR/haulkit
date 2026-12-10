/* eslint-disable @next/next/no-img-element */
"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ExpiryChip, Icon, Spinner, money } from "@/components/ui";
import { MessageRow, msgDate } from "@/components/receipts";
import { api, ApiError, fileUrl, getToken, API_URL, type Lang, type Message } from "@/lib/api";
import { useSession } from "@/lib/session";
import { CATEGORY_LABEL, DOC_LABEL, t } from "@/lib/i18n";
import { compressImage } from "@/lib/image";
import { pendingCount, queueUpload } from "@/lib/offlineQueue";
import { takePendingFile } from "@/lib/handoff";

type Phase = "idle" | "sending" | "reading" | "result" | "done" | "offline" | "error";

export default function Capture() {
  const { me, lang } = useSession();
  const trucks = me?.trucks ?? [];
  const [truckId, setTruckId] = useState<string | null>(me?.user.default_truck_id ?? (trucks.length === 1 ? trucks[0].id : null));
  const [phase, setPhase] = useState<Phase>("idle");
  const [msg, setMsg] = useState<Message | null>(null);
  const [preview, setPreview] = useState<string | null>(null); // local photo shown while it's being read
  const [sentText, setSentText] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [waitingFile, setWaitingFile] = useState<File | null>(null); // picked before choosing a truck
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const [fixing, setFixing] = useState(false);
  const [fixText, setFixText] = useState("");
  const [recording, setRecording] = useState(false);
  const [queued, setQueued] = useState(0);
  const [recent, setRecent] = useState<Message[] | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout>>();

  const loadRecent = useCallback(() => {
    api<Message[]>("/messages?limit=50").then(setRecent).catch(() => setRecent([]));
  }, []);

  useEffect(() => {
    pendingCount().then(setQueued);
    loadRecent();
    return () => clearTimeout(pollRef.current);
  }, [loadRecent]);

  const poll = useCallback((id: string) => {
    clearTimeout(pollRef.current);
    const tick = async () => {
      try {
        const m = await api<Message>(`/messages/${id}`);
        setMsg(m);
        if (m.status === "queued" || m.status === "processing") pollRef.current = setTimeout(tick, 1200);
        else setPhase("result");
      } catch {
        pollRef.current = setTimeout(tick, 2500);
      }
    };
    tick();
  }, []);

  async function send(blob: Blob | null, filename?: string, body?: string) {
    if (trucks.length > 1 && !truckId) {
      setErr(t(lang, "whichTruck"));
      return;
    }
    setErr("");
    setPhase("sending");
    setFixing(false);
    setSentText(body ?? null);
    const fd = new FormData();
    if (blob) fd.append("file", blob, filename || "upload");
    if (body) fd.append("text", body);
    if (truckId) fd.append("truck_id", truckId);
    try {
      const res = await fetch(`${API_URL}/uploads`, { method: "POST", body: fd, headers: { Authorization: `Bearer ${getToken()}` } });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new ApiError(res.status, j.detail || "Upload failed");
      }
      const m: Message = await res.json();
      setMsg(m);
      setPhase("reading");
      poll(m.id);
    } catch (e: unknown) {
      if (e instanceof ApiError) {
        setErr(e.message);
        setPhase("error");
      } else {
        // Network failure: keep it on the phone and send later.
        await queueUpload({ blob: blob ?? undefined, filename, text: body, truck_id: truckId ?? undefined });
        setQueued(await pendingCount());
        setPhase("offline");
      }
    }
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) sendFile(f);
  }

  async function sendFile(f: File) {
    if (trucks.length > 1 && !truckId) {
      setWaitingFile(f); // sent as soon as a truck is picked
      setErr(t(lang, "whichTruck"));
      return;
    }
    const blob = f.type === "application/pdf" ? f : await compressImage(f);
    if (f.type.startsWith("image/")) setPreview(URL.createObjectURL(blob));
    send(blob, blob === f ? f.name : "photo.jpg");
  }

  // A file picked on the Papers page, or one waiting for a truck to be chosen.
  useEffect(() => {
    const f = takePendingFile();
    if (f) sendFile(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (waitingFile && truckId) {
      const f = waitingFile;
      setWaitingFile(null);
      sendFile(f);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [truckId, waitingFile]);

  async function toggleRecord() {
    if (recording) {
      recRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m)) || "";
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        setRecording(false);
        const mime = (rec.mimeType || type || "audio/webm").split(";")[0];
        const blob = new Blob(chunks, { type: mime });
        if (blob.size > 0) send(blob, `voice.${mime.includes("mp4") ? "m4a" : mime.split("/")[1]}`);
      };
      recRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setErr("Microphone blocked. Allow mic access in your browser settings.");
    }
  }

  async function confirm() {
    if (!msg) return;
    try {
      await api(`/messages/${msg.id}/confirm`, { method: "POST", json: { truck_id: truckId } });
      setPhase("done");
      setTimeout(reset, 2000);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Couldn't save");
    }
  }

  async function submitFix(e: React.FormEvent) {
    e.preventDefault();
    if (!msg || !fixText.trim()) return;
    await api(`/messages/${msg.id}/fix`, { method: "POST", json: { text: fixText } });
    setFixText("");
    setFixing(false);
    setPhase("reading");
    poll(msg.id);
  }

  function reset() {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setSentText(null);
    setPhase("idle");
    setMsg(null);
    setErr("");
    setText("");
    setTyping(false);
    loadRecent();
  }

  const busy = phase === "sending" || phase === "reading";
  const truckName = trucks.find((x) => x.id === (msg?.truck_id || truckId))?.unit_no;

  // Today's numbers for the strip at the top
  const todays = (recent ?? []).filter((m) => msgDate(m).toDateString() === new Date().toDateString());
  const todayReceipts = todays.filter((m) => m.kind === "receipt" && m.result?.receipt);
  const todayTotal = todayReceipts.reduce((a, m) => a + (m.result?.receipt?.amount || 0), 0);

  return (
    <div className="flex flex-col pt-1">
      {/* Truck picker */}
      {trucks.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="flex-none text-xs font-bold uppercase tracking-wider text-white/40">{t(lang, "truck")}</span>
          {trucks.map((tr) => (
            <button key={tr.id} onClick={() => setTruckId(tr.id)} className={`flex flex-none items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-bold transition ${truckId === tr.id ? "bg-white text-ink" : "bg-white/[0.06] text-white/75"}`}>
              <Icon.Truck className="h-4 w-4" /> {tr.unit_no}
            </button>
          ))}
        </div>
      )}

      {/* Today strip */}
      {phase === "idle" && (
        <div className="mt-3 flex items-end justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-white/40">{t(lang, "today")}</p>
            <p className="font-display text-3xl font-extrabold tabular-nums tracking-tight">{money(todayTotal)}</p>
          </div>
          <span className="rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-white/70">{todayReceipts.length} {t(lang, "receiptsCount")}</span>
        </div>
      )}

      {queued > 0 && phase !== "offline" && (
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">{queued} waiting to send…</p>
      )}

      {/* ── Snap card: idle → reading → result → saved ── */}
      <div className="relative mt-4 overflow-hidden rounded-[2rem] border border-white/10 bg-[#15171c]">
        {(phase === "idle" || phase === "error") && (
          <div className="relative flex h-[min(340px,36svh)] min-h-[240px] w-full flex-col justify-center bg-[radial-gradient(ellipse_at_50%_30%,rgba(45,99,255,0.22),transparent_65%)] px-5">
            <p className="text-center font-display text-[1.7rem] font-extrabold tracking-tight">{t(lang, "snap")}</p>
            <p className="mt-1 text-center text-sm text-white/55">{t(lang, "snapHint")}</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button onClick={() => camRef.current?.click()} className="flex flex-col items-center gap-2 rounded-2xl bg-hivis px-3 py-5 font-bold text-[#0B0D17] transition active:scale-[0.98]">
                <Icon.Camera className="h-9 w-9" />{t(lang, "takePhoto")}
              </button>
              <button onClick={() => fileRef.current?.click()} className="flex flex-col items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] px-3 py-5 font-bold text-white transition active:scale-[0.98]">
                <Icon.Upload className="h-9 w-9" />{t(lang, "fromPhone")}
              </button>
            </div>
          </div>
        )}

        {busy && (
          <div className="relative h-[min(340px,36svh)] min-h-[240px]">
            {preview ? (
              <img src={preview} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center p-8 text-center">
                {sentText ? (
                  <p className="text-xl font-semibold leading-snug">“{sentText}”</p>
                ) : (
                  <span className="flex h-20 items-end gap-1.5">
                    {[18, 34, 52, 28, 60, 40, 22, 48, 30, 56, 24].map((h, i) => (
                      <span key={i} className="w-2 animate-pulse rounded-full bg-white/70" style={{ height: h, animationDelay: `${i * 90}ms` }} />
                    ))}
                  </span>
                )}
              </div>
            )}
            {preview && <span className="scanline" />}
            <div className="absolute inset-x-4 bottom-4 flex items-center gap-3 rounded-2xl bg-[#0f1115]/85 p-3.5 backdrop-blur">
              <Spinner className="h-5 w-5 text-hivis" />
              <div className="min-w-0">
                <p className="font-bold">{t(lang, "reading")}</p>
                {msg?.transcript && <p className="truncate text-sm text-white/60">“{msg.transcript}”</p>}
              </div>
            </div>
          </div>
        )}

        {phase === "result" && msg && (
          <ResultCard msg={msg} lang={lang} truckName={truckName} preview={preview} onYes={confirm} onFix={() => setFixing(true)} onDone={reset} />
        )}

        {phase === "done" && (
          <div className="flex h-[340px] animate-[rise_.35s_ease-out_both] flex-col items-center justify-center bg-cobalt-600 px-6 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-hivis text-ink"><Icon.Check className="h-8 w-8" /></span>
            <p className="mt-4 font-display text-2xl font-extrabold">{truckName ? `${t(lang, "savedTo")} Truck ${truckName}` : t(lang, "saved")}</p>
            {msg?.result?.receipt && (
              <p className="mt-1 text-cobalt-100">{CATEGORY_LABEL[msg.result.receipt.category] || msg.result.receipt.category} · {money(msg.result.receipt.amount)}</p>
            )}
          </div>
        )}

        {phase === "offline" && (
          <div className="flex h-[340px] flex-col items-center justify-center px-8 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-700"><Icon.Clock className="h-7 w-7" /></span>
            <p className="mt-4 text-xl font-bold">{t(lang, "saved")}</p>
            <p className="mt-1 text-white/60">{t(lang, "queuedOffline")}</p>
            <button onClick={reset} className="btn mt-6 bg-white text-ink">OK</button>
          </div>
        )}
      </div>

      {fixing && (
        <form onSubmit={submitFix} className="mt-3 flex gap-2">
          <input autoFocus className="input" placeholder={t(lang, "fixPh")} value={fixText} onChange={(e) => setFixText(e.target.value)} />
          <button className="btn-hivis px-5">{t(lang, "send")}</button>
        </form>
      )}
      {err && <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{err}</p>}

      {/* Other ways to send */}
      {(phase === "idle" || phase === "error") && (
        <>
          <p className="mt-6 text-xs font-bold uppercase tracking-wider text-white/40">{t(lang, "orSend")}</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <SendTile active={recording} live onClick={toggleRecord} icon={Icon.Mic} label={recording ? t(lang, "send") : t(lang, "voice")} />
            <SendTile active={typing} onClick={() => setTyping((v) => !v)} icon={Icon.Keyboard} label={t(lang, "type")} />
          </div>
          {recording && <p className="mt-3 text-center text-sm font-semibold text-red-300">● {t(lang, "recording")}</p>}
          {typing && (
            <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(null, undefined, text.trim()); }} className="mt-3">
              <textarea autoFocus rows={3} className="input" placeholder={t(lang, "typePh")} value={text} onChange={(e) => setText(e.target.value)} />
              <button className="btn-hivis mt-2 w-full" disabled={!text.trim()}>{t(lang, "send")}</button>
            </form>
          )}

          {/* Recent */}
          <div className="mt-8 flex items-baseline justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-white/40">{t(lang, "recent")}</p>
            <Link href="/app/history" className="text-sm font-semibold text-white/70">{t(lang, "seeAll")} →</Link>
          </div>
          <div className="mt-2.5 space-y-2">
            {!recent && <div className="flex justify-center py-6 text-white/40"><Spinner /></div>}
            {recent?.length === 0 && <p className="rounded-2xl border border-dashed border-white/10 px-5 py-6 text-center text-sm text-white/50">{t(lang, "nothing")}</p>}
            {recent?.slice(0, 3).map((m) => <Link key={m.id} href="/app/history" className="block"><MessageRow m={m} lang={lang} /></Link>)}
          </div>
          <p className="mt-6 text-center text-xs text-white/35">{t(lang, "safety")}</p>
        </>
      )}

      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
      <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={onPhoto} />
    </div>
  );
}

function SendTile({ icon: I, label, onClick, active = false, live = false }: { icon: (p: { className?: string }) => JSX.Element; label: string; onClick: () => void; active?: boolean; live?: boolean }) {
  return (
    <button onClick={onClick} className={`flex flex-col items-center gap-2 rounded-2xl border px-2 py-4 text-[13px] font-semibold transition active:scale-[0.97] ${active ? "border-hivis/60 bg-hivis/10 text-white" : "border-white/10 bg-white/[0.04] text-white/80"}`}>
      <span className={`relative flex h-11 w-11 items-center justify-center rounded-full ${active ? (live ? "pulse-ring bg-red-500 text-white" : "bg-hivis text-[#0B0D17]") : "bg-white/[0.07]"}`}>
        <I className="relative h-5 w-5" />
      </span>
      {label}
    </button>
  );
}

function ResultCard({ msg, lang, truckName, preview, onYes, onFix, onDone }: {
  msg: Message; lang: Lang; truckName?: string; preview: string | null; onYes: () => void; onFix: () => void; onDone: () => void;
}) {
  const r = msg.result;
  const review = msg.status === "needs_review";
  const photo = preview || (msg.media_url && msg.media_mime?.startsWith("image/") ? fileUrl(msg.media_url) : null);

  if (msg.kind === "question") {
    const d = msg.answer_document;
    return (
      <div className="p-5">
        {d ? (
          <>
            <p className="text-sm font-semibold text-white/55">{t(lang, "hereDoc")}</p>
            <a href={fileUrl(d.file_url) || "#"} target="_blank" rel="noreferrer" className="mt-3 flex items-center gap-3 rounded-2xl bg-cobalt-600 p-4 text-white">
              <Icon.Doc className="h-9 w-9" />
              <div>
                <p className="text-lg font-bold">{DOC_LABEL[d.doc_type]}</p>
                <p className="text-sm text-cobalt-100">{d.title}</p>
              </div>
            </a>
          </>
        ) : (
          <p className="text-lg font-bold">{t(lang, "notFoundDoc")}</p>
        )}
        <button onClick={onDone} className="btn mt-4 w-full bg-white text-ink">OK</button>
      </div>
    );
  }

  if (msg.kind === "document") {
    const d = r?.document;
    return (
      <div className="p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-cobalt-600/30 text-cobalt-200"><Icon.Doc /></span>
          <div>
            <p className="text-lg font-bold">{DOC_LABEL[d?.doc_type || "other"]}</p>
            {d?.expiry_date && <div className="mt-1 flex items-center gap-2 text-sm text-white/60">{t(lang, "expires")} {d.expiry_date} <ExpiryChip iso={d.expiry_date} /></div>}
          </div>
        </div>
        <p className="mt-4 text-white/65">{t(lang, "docSaved")}</p>
        <button onClick={onDone} className="btn-hivis mt-5 w-full py-4 text-base">OK</button>
      </div>
    );
  }

  const rc = r?.receipt;
  return (
    <div>
      {photo && (
        <div className="relative h-32 overflow-hidden">
          <img src={photo} alt="" className="h-full w-full object-cover opacity-60" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#15171c] to-transparent" />
        </div>
      )}
      <div className={`px-5 pb-5 ${photo ? "-mt-8 relative" : "pt-5"}`}>
        {msg.kind === "receipt" && rc && (
          <>
            <div className="flex items-center justify-between">
              <span className="chip bg-cobalt-600/30 text-cobalt-200">{CATEGORY_LABEL[rc.category] || rc.category}</span>
              {truckName && <span className="text-xs font-semibold text-white/45">Truck {truckName}</span>}
            </div>
            <p className="mt-3 font-display text-[2.6rem] font-extrabold leading-none tabular-nums tracking-tight">{money(rc.amount)}</p>
            <p className="mt-1.5 text-white/60">{[rc.vendor, rc.date].filter(Boolean).join(" · ")}</p>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center">
              {[[rc.litres != null ? `${rc.litres} L` : "—", t(lang, "litres")], [rc.gst != null ? money(rc.gst) : "—", t(lang, "gst")], [rc.province || "—", t(lang, "province")]].map(([v, l]) => (
                <div key={l}><p className="font-bold">{v}</p><p className="text-xs text-white/45">{l}</p></div>
              ))}
            </div>
          </>
        )}
        {msg.kind === "trip" && r?.trip && (
          <div>
            <span className="chip bg-cobalt-600/30 text-cobalt-200">{t(lang, "trips")}</span>
            <p className="mt-3 font-display text-2xl font-extrabold tracking-tight">{r.trip.route_text}</p>
            <p className="mt-1 text-white/60">{r.trip.legs.reduce((a, l) => a + l.km, 0).toLocaleString()} km</p>
            <div className="mt-3 space-y-2">
              {r.trip.legs.map((l) => {
                const max = Math.max(...r.trip!.legs.map((x) => x.km));
                return (
                  <div key={l.jurisdiction}>
                    <div className="flex justify-between text-sm"><span className="text-white/70">{l.jurisdiction}</span><span className="font-semibold tabular-nums">{l.km.toLocaleString()} km</span></div>
                    <div className="mt-1 h-2 rounded-full bg-white/10"><div className="h-2 rounded-full bg-hivis" style={{ width: `${(l.km / max) * 100}%` }} /></div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {(msg.kind === "unknown" || !r || (!rc && !r.trip)) && <p className="pt-2 text-lg font-bold">{t(lang, "savedReview")}</p>}

        {r?.confirm_text && <p className="mt-4 text-lg font-semibold leading-snug">{r.confirm_text}</p>}
        {review && <p className="mt-3 rounded-xl bg-orange-50 px-3.5 py-2.5 text-sm font-medium text-orange-800">{t(lang, "personCheck")}</p>}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button onClick={onYes} className="btn-hivis py-4 text-lg"><Icon.Check /> {t(lang, "yes")}</button>
          <button onClick={onFix} className="btn border border-white/15 bg-white/[0.06] py-4 text-lg text-white">{t(lang, "fix")}</button>
        </div>
      </div>
    </div>
  );
}
