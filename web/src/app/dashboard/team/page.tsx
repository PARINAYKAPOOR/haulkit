"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui";
import { api, fmtPhone, type User } from "@/lib/api";
import { useSession } from "@/lib/session";
import { LANGS } from "@/lib/i18n";

export default function Team() {
  const { me, refresh } = useSession();
  const [people, setPeople] = useState<User[]>([]);
  const [truck, setTruck] = useState({ unit_no: "", plate: "" });
  const [driver, setDriver] = useState({ name: "", contact: "", truck_id: "", language: "pa" });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = () => api<User[]>("/drivers").then(setPeople).catch(() => {});
  useEffect(() => {
    load();
  }, []);

  async function addTruck(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      await api("/trucks", { method: "POST", json: { unit_no: truck.unit_no, plate: truck.plate || null } });
      setTruck({ unit_no: "", plate: "" });
      await refresh();
    } catch (x: any) {
      setErr(x.message);
    }
  }

  async function addDriver(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      const { contact, ...rest } = driver;
      const isEmail = contact.includes("@");
      await api("/drivers", { method: "POST", json: { ...rest, truck_id: driver.truck_id || null, [isEmail ? "email" : "phone"]: contact.trim() } });
      setMsg(`${driver.name} can now sign in with ${contact.trim()}. Haulkit sends them a code there, no password.`);
      setDriver({ name: "", contact: "", truck_id: "", language: "pa" });
      load();
    } catch (x: any) {
      setErr(x.message);
    }
  }

  const truckName = (id: string | null) => (id ? `Truck ${me?.trucks.find((t) => t.id === id)?.unit_no ?? "?"}` : "No truck");

  return (
    <div>
      <h1 className="display text-4xl sm:text-5xl">Trucks & drivers</h1>
      <p className="mt-1 text-ink-soft">Drivers sign in with a text code. They see the camera, their own uploads and their truck's documents. Never your money.</p>
      {err && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{err}</p>}
      {msg && <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{msg}</p>}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          <h2 className="font-bold">Trucks</h2>
          <div className="mt-4 space-y-2">
            {me?.trucks.map((t) => (
              <div key={t.id} className="flex items-center gap-3 rounded-xl bg-mist px-4 py-3">
                <Icon.Truck className="h-5 w-5 text-cobalt-600" />
                <span className="font-semibold">Truck {t.unit_no}</span>
                <span className="text-sm text-ink-soft">{t.plate}</span>
              </div>
            ))}
          </div>
          <form onSubmit={addTruck} className="mt-4 flex gap-2">
            <input className="input w-28" placeholder="Unit #" value={truck.unit_no} onChange={(e) => setTruck({ ...truck, unit_no: e.target.value })} required />
            <input className="input" placeholder="Plate" value={truck.plate} onChange={(e) => setTruck({ ...truck, plate: e.target.value })} />
            <button className="btn-primary flex-none">Add</button>
          </form>
        </section>

        <section className="card p-6">
          <h2 className="font-bold">People</h2>
          <div className="mt-4 divide-y divide-line">
            {people.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-semibold">{p.name || p.email || fmtPhone(p.phone)}</p>
                  <p className="text-sm text-ink-soft">{p.email || fmtPhone(p.phone)} · {truckName(p.default_truck_id)}</p>
                </div>
                <span className={`chip ${p.role === "owner" ? "bg-ink text-white" : "bg-cobalt-50 text-cobalt-700"}`}>{p.role}</span>
              </div>
            ))}
          </div>
          <form onSubmit={addDriver} className="mt-4 grid grid-cols-2 gap-2">
            <input className="input" placeholder="Driver name" value={driver.name} onChange={(e) => setDriver({ ...driver, name: e.target.value })} required />
            <input className="input" placeholder="Driver's email (or phone)" autoComplete="off" value={driver.contact} onChange={(e) => setDriver({ ...driver, contact: e.target.value })} required />
            <select className="input" value={driver.truck_id} onChange={(e) => setDriver({ ...driver, truck_id: e.target.value })}>
              <option value="">Truck…</option>
              {me?.trucks.map((t) => <option key={t.id} value={t.id}>Truck {t.unit_no}</option>)}
            </select>
            <select className="input" value={driver.language} onChange={(e) => setDriver({ ...driver, language: e.target.value })}>
              {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
            <button className="btn-primary col-span-2">Invite driver</button>
          </form>
        </section>
      </div>
    </div>
  );
}
