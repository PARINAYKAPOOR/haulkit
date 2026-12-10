"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Empty, ExpiryChip, Icon, Spinner, fmtDate, money } from "@/components/ui";
import { api, type ReminderT } from "@/lib/api";
import { useSession } from "@/lib/session";
import { CATEGORY_LABEL, DOC_LABEL } from "@/lib/i18n";

interface Dash {
  month: string;
  spend_month: number;
  by_truck: { truck_id: string | null; unit_no: string; spend: number }[];
  by_category: { category: string; amount: number }[];
  pending_approvals: number;
  ifta: { year: number; quarter: number; due_date: string };
  renewals: ReminderT[];
}

export default function Overview() {
  const { me, lang } = useSession();
  const [d, setD] = useState<Dash | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api<Dash>("/dashboard").then(setD).catch((e) => setErr(e.message));
  }, []);

  if (err) return <p className="text-red-700">{err}</p>;
  if (!d) return <div className="flex justify-center pt-20 text-cobalt-600"><Spinner className="h-8 w-8" /></div>;

  const monthName = new Date(d.month + "-01T00:00:00").toLocaleDateString("en-CA", { month: "long", year: "numeric" });
  const maxCat = Math.max(1, ...d.by_category.map((c) => c.amount));
  const firstName = me?.user.name?.split(" ")[0];
  const truckName = (id: string | null) => me?.trucks.find((x) => x.id === id)?.unit_no;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-ink-soft">{monthName}</p>
          <h1 className="mt-1 display text-4xl sm:text-5xl">
            {firstName ? <>{lang === "pa" ? "Sat sri akal" : lang === "hi" ? "Namaste" : "Welcome back"}, <span className="mark">{firstName}.</span></> : "Overview"}
          </h1>
        </div>
        {d.pending_approvals > 0 && (
          <Link href="/dashboard/expenses" className="btn-ghost text-sm">
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-cobalt-600 px-1.5 text-xs text-white">{d.pending_approvals}</span>
            receipts being checked <Icon.Arrow className="h-4 w-4" />
          </Link>
        )}
      </div>

      {/* KPI row */}
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <div className="card p-6">
          <p className="text-sm font-semibold text-ink-soft">Spend this month</p>
          <p className="mt-2 text-3xl font-bold tracking-tight">{money(d.spend_month)}</p>
          <p className="mt-1 text-sm text-ink-faint">{d.by_truck.length} truck{d.by_truck.length === 1 ? "" : "s"}</p>
        </div>
        <Link href="/dashboard/ifta" className="card p-6 transition hover:border-cobalt-200">
          <p className="text-sm font-semibold text-ink-soft">IFTA Q{d.ifta.quarter} {d.ifta.year}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight">Due {fmtDate(d.ifta.due_date).replace(/, \d{4}$/, "")}</p>
          <p className="mt-1 text-sm text-cobalt-600">View draft →</p>
        </Link>
        <Link href="/dashboard/compliance" className="card p-6 transition hover:border-cobalt-200">
          <p className="text-sm font-semibold text-ink-soft">Renewals in next 60 days</p>
          <p className="mt-2 text-3xl font-bold tracking-tight">{d.renewals.length}</p>
          <p className="mt-1 text-sm text-ink-faint">{d.renewals.filter((r) => new Date(r.due_date) < new Date(Date.now() + 7 * 864e5)).length} within a week</p>
        </Link>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        {/* Per truck */}
        <section className="card p-6">
          <h2 className="font-bold">Cost by truck</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {d.by_truck.map((t) => (
              <Link key={t.unit_no} href={t.truck_id ? `/dashboard/expenses?truck=${t.truck_id}` : "/dashboard/expenses"} className="flex items-center gap-4 rounded-xl bg-mist p-4 transition hover:bg-cobalt-50">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-cobalt-600"><Icon.Truck /></div>
                <div>
                  <p className="text-sm font-semibold text-ink-soft">{t.truck_id ? `Truck ${t.unit_no}` : t.unit_no}</p>
                  <p className="text-xl font-bold">{money(t.spend)}</p>
                </div>
              </Link>
            ))}
          </div>
          <h2 className="mt-8 font-bold">By category</h2>
          <div className="mt-4 space-y-3">
            {d.by_category.length === 0 && <Empty>No expenses yet this month.</Empty>}
            {d.by_category.map((c) => (
              <div key={c.category}>
                <div className="flex justify-between text-sm"><span className="font-medium">{CATEGORY_LABEL[c.category] || c.category}</span><span className="font-semibold">{money(c.amount)}</span></div>
                <div className="mt-1.5 h-2 rounded-full bg-mist"><div className="h-2 rounded-full bg-cobalt-600" style={{ width: `${(c.amount / maxCat) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </section>

        {/* Renewals */}
        <section className="card p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Coming up</h2>
            <Link href="/dashboard/compliance" className="text-sm font-semibold text-cobalt-600">All →</Link>
          </div>
          <div className="mt-4 space-y-2">
            {d.renewals.length === 0 && <Empty>Nothing expiring in the next 60 days.</Empty>}
            {d.renewals.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{DOC_LABEL[r.doc_type] || r.doc_type}{r.truck_id ? ` · Truck ${truckName(r.truck_id)}` : ""}</p>
                  <p className="text-sm text-ink-soft">{fmtDate(r.due_date)}</p>
                </div>
                <ExpiryChip iso={r.due_date} />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
