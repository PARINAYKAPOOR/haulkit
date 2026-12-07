"use client";

import { useEffect, useState } from "react";
import { Empty, ExpiryChip, Icon, Spinner } from "@/components/ui";
import { api, fileUrl, type Doc } from "@/lib/api";
import { useSession } from "@/lib/session";
import { DOC_LABEL, t } from "@/lib/i18n";

export default function Documents() {
  const { me, lang } = useSession();
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const truckName = (id: string | null) => me?.trucks.find((x) => x.id === id)?.unit_no;

  useEffect(() => {
    api<Doc[]>("/documents").then(setDocs).catch(() => setDocs([]));
  }, []);

  if (!docs) return <div className="flex justify-center pt-16 text-cobalt-600"><Spinner /></div>;

  return (
    <div className="pt-2">
      <h1 className="display text-4xl">{t(lang, "documents")}</h1>
      <div className="mt-4 space-y-3">
        {docs.length === 0 && <Empty>{t(lang, "noDocs")}</Empty>}
        {docs.map((d) => {
          const url = fileUrl(d.file_url);
          const Inner = (
            <>
              <div className="flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-cobalt-50 text-cobalt-600"><Icon.Doc /></div>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold">{DOC_LABEL[d.doc_type] || d.doc_type}</p>
                <p className="truncate text-sm text-ink-soft">{[d.title, d.truck_id ? `${t(lang, "truck")} ${truckName(d.truck_id)}` : null].filter(Boolean).join(" · ")}</p>
              </div>
              <ExpiryChip iso={d.expiry_date} />
            </>
          );
          return url ? (
            <a key={d.id} href={url} target="_blank" rel="noreferrer" className="card flex items-center gap-4 p-4 transition active:scale-[0.99]">{Inner}</a>
          ) : (
            <div key={d.id} className="card flex items-center gap-4 p-4">{Inner}</div>
          );
        })}
      </div>
    </div>
  );
}
