"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExpiryChip, Icon, Spinner, money } from "@/components/ui";
import { api, ApiError, fileUrl, getToken, API_URL, type Message } from "@/lib/api";
import { useSession } from "@/lib/session";
import { CATEGORY_LABEL, DOC_LABEL, t } from "@/lib/i18n";
import { compressImage } from "@/lib/image";
import { pendingCount, queueUpload } from "@/lib/offlineQueue";

type Phase = "idle" | "sending" | "reading" | "result" | "done" | "offline" | "error";

export default function Capture() {
  const { me, lang } = useSession();
  const trucks = me?.trucks ?? [];
  const [truckId, setTruckId] = useState<string | null>(me?.user.default_truck_id ?? (trucks.length === 1 ? trucks[0].id : null));
  const [phase, setPhase] = useState<Phase>("idle");
  const [msg, setMsg] = useState<Message | null>(null);
  const [err, setErr] = useState("");
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const [fixing, setFixing] = useState(false);
  const [fixText, setFixText] = useState("");
  const [recording, setRecording] = useState(false);
  const [queued, setQueued] = useState(0);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    pendingCount().then(setQueued);
    return () => clearTimeout(pollRef.current);
  }, []);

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
    } catch (e: any) {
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
    if (!f) return;
    const blob = f.type === "application/pdf" ? f : await compressImage(f);
    send(blob, blob === f ? f.name : "photo.jpg");
  }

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
      setTimeout(reset, 1800);
    } catch (e: any) {
      setErr(e.message);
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
    setPhase("idle");
    setMsg(null);
    setErr("");
    setText("");
    setTyping(false);
  }

  const busy = phase === "sending" || phase === "reading";

  return (
    <div className="flex flex-col">
      {/* Truck picker */}
      {trucks.length > 1 && (
        <div className="mt-2">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-faint">{t(lang, "truck")}</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {trucks.map((tr) => (
              <button key={tr.id} onClick={() => setTruckId(tr.id)} className={`flex flex-none items-center gap-2 rounded-full border px-4 py-2.5 text-base font-bold transition ${truckId === tr.id ? "border-cobalt-600 bg-cobalt-600 text-white" : "border-line text-ink"}`}>
                <Icon.Truck className="h-5 w-5" /> {tr.unit_no}
              </button>
            ))}
          </div>
        </div>
      )}

      {queued > 0 && phase !== "offline" && (
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">{queued} waiting to send…</p>
      )}

      {/* Result / status card */}
      {phase !== "idle" && (
        <div className="mt-4">
          {busy && (
            <div className="card flex items-center gap-4 p-5">
              <Spinner className="h-7 w-7 text-cobalt-600" />
              <div>
                <p className="text-lg font-bold">{t(lang, "reading")}</p>
                {msg?.transcript && <p className="mt-1 text-sm text-ink-soft">“{msg.transcript}”</p>}
              </div>
            </div>
          )}
          {phase === "offline" && (
            <div className="card p-5">
              <p className="text-lg font-bold">{t(lang, "saved")}</p>
              <p className="mt-1 text-ink-soft">{t(lang, "queuedOffline")}</p>
              <button onClick={reset} className="btn-ghost mt-4 w-full">OK</button>
            </div>
          )}
          {phase === "done" && (
            <div className="card flex items-center gap-3 border-emerald-200 bg-emerald-50 p-5 text-emerald-800">
              <Icon.Check className="h-8 w-8" />
              <p className="text-lg font-bold">{t(lang, "saved")}</p>
            </div>
          )}
          {phase === "result" && msg && (
            <ResultCard
              msg={msg}
              lang={lang}
              onYes={confirm}
              onFix={() => setFixing(true)}
              onDone={reset}
            />
          )}
          {fixing && (
            <form onSubmit={submitFix} className="mt-3 flex gap-2">
              <input autoFocus className="input" placeholder={t(lang, "fixPh")} value={fixText} onChange={(e) => setFixText(e.target.value)} />
              <button className="btn-primary px-4">{t(lang, "send")}</button>
            </form>
          )}
        </div>
      )}
      {err && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{err}</p>}

      {/* Capture controls */}
      {(phase === "idle" || phase === "error") && (
        <>
          <div className="flex flex-col items-center pt-10">
            <button
              onClick={() => camRef.current?.click()}
              className="relative flex h-44 w-44 items-center justify-center rounded-full bg-cobalt-600 text-white shadow-lift transition active:scale-95"
              aria-label={t(lang, "snap")}
            >
              <Icon.Camera className="h-16 w-16" />
            </button>
            <p className="mt-5 text-2xl font-bold">{t(lang, "snap")}</p>
            <p className="mt-1 text-ink-soft">{t(lang, "snapHint")}</p>
          </div>

          <div className="mt-10 grid grid-cols-3 gap-3">
            <button onClick={toggleRecord} className={`relative flex flex-col items-center gap-2 rounded-2xl border px-2 py-4 text-sm font-semibold transition ${recording ? "border-red-500 bg-red-50 text-red-600" : "border-line text-ink"}`}>
              <span className={`relative flex h-11 w-11 items-center justify-center rounded-full ${recording ? "pulse-ring bg-red-500 text-white" : "bg-mist"}`}>
                <Icon.Mic className="relative h-6 w-6" />
              </span>
              {recording ? t(lang, "send") : t(lang, "voice")}
            </button>
            <button onClick={() => setTyping((v) => !v)} className="flex flex-col items-center gap-2 rounded-2xl border border-line px-2 py-4 text-sm font-semibold">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-mist"><Icon.Keyboard className="h-6 w-6" /></span>
              {t(lang, "type")}
            </button>
            <button onClick={() => fileRef.current?.click()} className="flex flex-col items-center gap-2 rounded-2xl border border-line px-2 py-4 text-sm font-semibold">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-mist"><Icon.Upload className="h-6 w-6" /></span>
              {t(lang, "upload")}
            </button>
          </div>
          {recording && <p className="mt-3 text-center text-sm font-semibold text-red-600">{t(lang, "recording")}</p>}
          {typing && (
            <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(null, undefined, text.trim()); }} className="mt-4">
              <textarea autoFocus rows={3} className="input" placeholder={t(lang, "typePh")} value={text} onChange={(e) => setText(e.target.value)} />
              <button className="btn-primary mt-2 w-full" disabled={!text.trim()}>{t(lang, "send")}</button>
            </form>
          )}
          <p className="mt-6 text-center text-xs text-ink-faint">{t(lang, "safety")}</p>
        </>
      )}

      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
      <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={onPhoto} />
    </div>
  );
}

function ResultCard({ msg, lang, onYes, onFix, onDone }: { msg: Message; lang: any; onYes: () => void; onFix: () => void; onDone: () => void }) {
  const r = msg.result;
  const review = msg.status === "needs_review";

  if (msg.kind === "question") {
    const d = msg.answer_document;
    return (
      <div className="card p-5">
        {d ? (
          <>
            <p className="text-sm font-semibold text-ink-soft">{t(lang, "hereDoc")}</p>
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
        <button onClick={onDone} className="btn-ghost mt-4 w-full">OK</button>
      </div>
    );
  }

  if (msg.kind === "document") {
    const d = r?.document;
    return (
      <div className="card p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cobalt-50 text-cobalt-600"><Icon.Doc /></div>
          <div>
            <p className="text-lg font-bold">{DOC_LABEL[d?.doc_type || "other"]}</p>
            {d?.expiry_date && <div className="mt-1 flex items-center gap-2 text-sm text-ink-soft">{t(lang, "expires")} {d.expiry_date} <ExpiryChip iso={d.expiry_date} /></div>}
          </div>
        </div>
        <p className="mt-4 text-ink-soft">{t(lang, "docSaved")}</p>
        <button onClick={onDone} className="btn-primary mt-4 w-full py-4 text-base">OK</button>
      </div>
    );
  }

  return (
    <div className={`card p-5 ${review ? "border-orange-200" : ""}`}>
      {msg.media_url && msg.media_mime?.startsWith("image/") && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={fileUrl(msg.media_url)!} alt="" className="mb-4 h-28 w-full rounded-xl object-cover" />
      )}
      {msg.kind === "receipt" && r?.receipt && (
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-ink-soft">{CATEGORY_LABEL[r.receipt.category] || r.receipt.category}</p>
            <p className="text-3xl font-bold tracking-tight">{money(r.receipt.amount)}</p>
            <p className="mt-1 text-ink-soft">{[r.receipt.vendor, r.receipt.province, r.receipt.litres ? `${r.receipt.litres} L` : null].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-cobalt-50 text-cobalt-600"><Icon.Receipt className="h-6 w-6" /></div>
        </div>
      )}
      {msg.kind === "trip" && r?.trip && (
        <div>
          <p className="text-sm font-semibold text-ink-soft">Trip</p>
          <p className="text-xl font-bold">{r.trip.route_text}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {r.trip.legs.map((l) => <span key={l.jurisdiction} className="chip bg-mist text-ink">{l.jurisdiction} · {l.km.toLocaleString()} km</span>)}
          </div>
        </div>
      )}
      {(msg.kind === "unknown" || !r || (!r.receipt && !r.trip)) && (
        <p className="text-lg font-bold">{t(lang, "savedReview")}</p>
      )}
      {r?.confirm_text && <p className="mt-4 text-lg font-semibold">{r.confirm_text}</p>}
      {review && <p className="mt-2 rounded-xl bg-orange-50 px-3 py-2 text-sm font-medium text-orange-800">{t(lang, "savedReview")}</p>}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button onClick={onYes} className="btn-primary py-4 text-lg"><Icon.Check /> {t(lang, "yes")}</button>
        <button onClick={onFix} className="btn-ghost py-4 text-lg">{t(lang, "fix")}</button>
      </div>
    </div>
  );
}
