// Uploads taken with no signal are stored in IndexedDB and sent when the phone is back online.
import { API_URL, getToken } from "./api";

const DB = "haulkit-offline";
const STORE = "uploads";

interface Pending { id?: number; blob?: Blob; filename?: string; text?: string; truck_id?: string; at: number }

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function queueUpload(p: Omit<Pending, "at" | "id">) {
  const db = await open();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).add({ ...p, at: Date.now() });
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function pendingCount(): Promise<number> {
  try {
    const db = await open();
    return await new Promise((res) => {
      const r = db.transaction(STORE).objectStore(STORE).count();
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(0);
    });
  } catch {
    return 0;
  }
}

export async function flushQueue(): Promise<number> {
  let sent = 0;
  try {
    const db = await open();
    const all: Pending[] = await new Promise((res) => {
      const r = db.transaction(STORE).objectStore(STORE).getAll();
      r.onsuccess = () => res(r.result);
      r.onerror = () => res([]);
    });
    for (const p of all) {
      const fd = new FormData();
      if (p.blob) fd.append("file", p.blob, p.filename || "upload");
      if (p.text) fd.append("text", p.text);
      if (p.truck_id) fd.append("truck_id", p.truck_id);
      const r = await fetch(`${API_URL}/uploads`, { method: "POST", body: fd, headers: { Authorization: `Bearer ${getToken()}` } });
      if (!r.ok && r.status < 500) {
        // Rejected for good (bad file): drop it so it doesn't block the queue.
      } else if (!r.ok) break;
      await new Promise<void>((res) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).delete(p.id!);
        tx.oncomplete = () => res();
      });
      sent++;
    }
  } catch {}
  return sent;
}
