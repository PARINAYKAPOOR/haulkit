"use client";

import { useEffect, useState } from "react";
import { Empty, Icon, Spinner, StatusChip, money } from "@/components/ui";
import { api, type Message } from "@/lib/api";
import { useSession } from "@/lib/session";
import { CATEGORY_LABEL, DOC_LABEL, t } from "@/lib/i18n";

export default function History() {
  const { lang } = useSession();
  const [items, setItems] = useState<Message[] | null>(null);

  useEffect(() => {
    api<Message[]>("/messages?limit=50").then(setItems).catch(() => setItems([]));
  }, []);

  if (!items) return <div className="flex justify-center pt-16 text-cobalt-600"><Spinner /></div>;

  return (
    <div className="pt-2">
      <h1 className="display text-4xl">{t(lang, "history")}</h1>
      <div className="mt-4 divide-y divide-line">
        {items.length === 0 && <Empty>{t(lang, "nothing")}</Empty>}
        {items.map((m) => {
          const r = m.result;
          let title = m.raw_text || m.transcript || "Upload";
          let sub = "";
          if (m.kind === "receipt" && r?.receipt) {
            title = `${CATEGORY_LABEL[r.receipt.category] || r.receipt.category} · ${money(r.receipt.amount)}`;
            sub = r.receipt.vendor || "";
          } else if (m.kind === "trip" && r?.trip) {
            title = r.trip.route_text || "Trip";
            sub = `${r.trip.legs.reduce((a, l) => a + l.km, 0).toLocaleString()} km`;
          } else if (m.kind === "document" && r?.document) {
            title = DOC_LABEL[r.document.doc_type] || "Document";
            sub = r.document.expiry_date ? `${t(lang, "expires")} ${r.document.expiry_date}` : "";
          }
          const IconC = m.kind === "trip" ? Icon.Map : m.kind === "document" ? Icon.Doc : m.type === "audio" ? Icon.Mic : Icon.Receipt;
          return (
            <div key={m.id} className="flex items-center gap-3 py-4">
              <div className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-mist text-ink-soft"><IconC className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{title}</p>
                <p className="truncate text-sm text-ink-soft">{[sub, new Date(m.created_at + "Z").toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })].filter(Boolean).join(" · ")}</p>
              </div>
              <StatusChip status={m.status} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
