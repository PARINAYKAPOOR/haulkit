"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { setPendingFile } from "@/lib/handoff";
import { Empty, ExpiryChip, Icon, Spinner } from "@/components/ui";
import { api, fileUrl, type Doc } from "@/lib/api";
import { useSession } from "@/lib/session";
import { DOC_LABEL, t } from "@/lib/i18n";

export default function Documents() {
  const { me, lang } = useSession();
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const router = useRouter();
  const pickRef = useRef<HTMLInputElement>(null);
  const truckName = (id: string | null) => me?.trucks.find((x) => x.id === id)?.unit_no;

  useEffect(() => {
    api<Doc[]>("/documents").then(setDocs).catch(() => setDocs([]));
  }, []);

  if (!docs) return <div className="flex justify-center pt-16 text-cobalt-600"><Spinner /></div>;

  return (
    <div className="pt-2">
      <div className="flex items-center justify-between gap-3">
        <h1 className="display text-3xl">{t(lang, "documents")}</h1>
        <button onClick={() => pickRef.current?.click()} className="flex shrink-0 items-center gap-1.5 rounded-full bg-hivis px-4 py-2.5 text-sm font-bold text-[#0B0D17] active:scale-[0.98]">
          <Icon.Plus className="h-4 w-4" />{t(lang, "addDoc")}
        </button>
      </div>
      {/* The picked file goes to the Upload page, which reads it and asks the driver to confirm. */}
      <input
        ref={pickRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) { setPendingFile(f); router.push("/app"); }
        }}
      />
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
