"use client";

import { useEffect, useState } from "react";
import { Empty, ExpiryChip, Icon, Spinner, daysUntil, fmtDate } from "@/components/ui";
import { api, fileUrl, type Doc, type ReminderT } from "@/lib/api";
import { useSession } from "@/lib/session";
import { DOC_LABEL } from "@/lib/i18n";

export default function Compliance() {
  const { me } = useSession();
  const [rem, setRem] = useState<ReminderT[] | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const truckName = (id: string | null) => (id ? `Truck ${me?.trucks.find((t) => t.id === id)?.unit_no ?? "?"}` : "Company");

  const load = () => {
    api<ReminderT[]>("/reminders").then(setRem).catch(() => setRem([]));
    api<Doc[]>("/documents").then(setDocs).catch(() => {});
  };
  useEffect(load, []);

  async function renewed(id: string) {
    await api(`/reminders/${id}/renewed`, { method: "POST" });
    load();
  }

  // Group by month for a simple calendar view
  const groups = (rem ?? []).reduce<Record<string, ReminderT[]>>((acc, r) => {
    const k = r.due_date.slice(0, 7);
    (acc[k] ||= []).push(r);
    return acc;
  }, {});

  return (
    <div>
      <h1 className="display text-4xl sm:text-5xl">Renewals & vault</h1>
      <p className="mt-1 text-ink-soft">We text you 60, 30 and 7 days before anything expires, then daily until it's renewed. Snap the new document to close a reminder.</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <section>
          <h2 className="font-bold">Calendar</h2>
          {!rem ? (
            <div className="flex justify-center p-10 text-cobalt-600"><Spinner /></div>
          ) : rem.length === 0 ? (
            <div className="mt-3"><Empty>No renewals tracked yet. Upload your cab card, insurance and CVIP.</Empty></div>
          ) : (
            <div className="mt-3 space-y-6">
              {Object.entries(groups).map(([month, items]) => (
                <div key={month}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-faint">
                    {new Date(month + "-01T00:00:00").toLocaleDateString("en-CA", { month: "long", year: "numeric" })}
                  </p>
                  <div className="space-y-2">
                    {items.map((r) => {
                      const d = daysUntil(r.due_date);
                      return (
                        <div key={r.id} className={`card flex items-center gap-4 p-4 ${d <= 7 ? "border-red-200" : ""}`}>
                          <div className="flex w-12 flex-none flex-col items-center rounded-xl bg-mist py-1.5">
                            <span className="text-[11px] font-semibold uppercase text-ink-faint">{new Date(r.due_date + "T00:00:00").toLocaleDateString("en-CA", { month: "short" })}</span>
                            <span className="text-lg font-bold leading-tight">{r.due_date.slice(8)}</span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold">{DOC_LABEL[r.doc_type] || r.doc_type}</p>
                            <p className="truncate text-sm text-ink-soft">{truckName(r.truck_id)}{r.title ? ` · ${r.title}` : ""}</p>
                          </div>
                          <div className="flex flex-col items-end gap-1.5">
                            <ExpiryChip iso={r.due_date} />
                            <button className="text-xs font-semibold text-cobalt-600" onClick={() => renewed(r.id)}>Mark renewed</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="font-bold">Document vault</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {docs.length === 0 && <div className="sm:col-span-2"><Empty>No documents yet.</Empty></div>}
            {docs.map((d) => {
              const url = fileUrl(d.file_url);
              return (
                <div key={d.id} className="card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cobalt-50 text-cobalt-600"><Icon.Doc className="h-5 w-5" /></div>
                    {d.confirmed ? <ExpiryChip iso={d.expiry_date} /> : <span className="chip bg-orange-50 text-orange-700">Checking</span>}
                  </div>
                  <p className="mt-3 font-semibold">{DOC_LABEL[d.doc_type] || d.doc_type}</p>
                  <p className="text-sm text-ink-soft">{truckName(d.truck_id)} · {d.expiry_date ? `exp. ${fmtDate(d.expiry_date)}` : "no expiry"}</p>
                  {url ? (
                    <a href={url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-semibold text-cobalt-600">Open →</a>
                  ) : (
                    <p className="mt-3 text-xs text-ink-faint">Demo record, no file</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
