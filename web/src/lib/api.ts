export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const TOKEN_KEY = "haulkit.token";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(t: string | null) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {}
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let body = init.body;
  if (init.json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(init.json);
  }
  const res = await fetch(`${API_URL}${path}`, { ...init, headers, body });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const j = await res.json();
      msg = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail);
    } catch {}
    throw new ApiError(res.status, msg);
  }
  const ct = res.headers.get("content-type") || "";
  return (ct.includes("application/json") ? res.json() : res.text()) as Promise<T>;
}

/** Download a protected file (CSV) using the bearer token. */
export async function download(path: string, filename: string) {
  const res = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new ApiError(res.status, "Download failed");
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export const fileUrl = (p?: string | null) => (p ? `${API_URL}${p}` : null);

// ---------- types ----------
export type Role = "owner" | "driver" | "reviewer"; // reviewer = Haulkit admin who checks and approves
export type Lang = "en" | "pa" | "hi";
export interface User { id: string; phone: string | null; email: string | null; name: string | null; role: Role; language: Lang; company_id: string | null; default_truck_id: string | null }
export interface Company { id: string; legal_name: string; nsc_number: string | null; ifta_account: string | null; plan: string; language: Lang }
export interface Truck { id: string; unit_no: string; plate: string | null; vin: string | null; irp_account: string | null }
export interface Me { user: User; company: Company | null; trucks: Truck[] }

export interface Extraction {
  kind: "receipt" | "trip" | "document" | "question" | "unknown";
  confidence: number;
  confirm_text: string;
  review_reasons?: string[];
  receipt?: { date: string | null; vendor: string | null; category: string; amount: number | null; gst: number | null; province: string | null; litres: number | null } | null;
  trip?: { date: string | null; route_text: string | null; legs: { jurisdiction: string; km: number }[] } | null;
  document?: { doc_type: string; title: string | null; expiry_date: string | null } | null;
  question?: { intent: string; doc_type: string | null } | null;
}
export interface Message {
  id: string; type: string; kind: string | null; status: string; truck_id: string | null; raw_text: string | null;
  transcript: string | null; result: Extraction | null; media_url: string | null; media_mime: string | null; created_at: string;
  answer_document?: Doc | null; company_name?: string; expense?: Expense | null; trip?: Trip | null; document?: Doc | null; error?: string | null;
}
export interface Expense { id: string; truck_id: string | null; date: string | null; vendor: string | null; category: string; amount: number; gst: number | null; province: string | null; status: string; review_reason: string | null; confidence: number | null; litres: number | null; message_id: string | null; media_url?: string | null; media_mime?: string | null; source?: string; created_at?: string | null }
export interface Trip { id: string; truck_id: string | null; date: string | null; route_text: string | null; status: string; source?: string | null; legs: { jurisdiction: string; km: number }[]; total_km: number }
export interface Doc { id: string; truck_id: string | null; doc_type: string; title: string | null; issue_date: string | null; expiry_date: string | null; confirmed: boolean; file_url: string | null; file_mime: string | null }
export interface ReminderT { id: string; document_id: string; due_date: string; doc_type: string; truck_id: string | null; title: string | null }

/** "+17805550102" / "7805550102" → "+1 780 555 0102"; anything else is returned unchanged. */
export function fmtPhone(p: string | null | undefined): string {
  if (!p) return "";
  const d = p.replace(/\D/g, "");
  const ten = d.length === 11 && d.startsWith("1") ? d.slice(1) : d.length === 10 ? d : null;
  return ten ? `+1 ${ten.slice(0, 3)} ${ten.slice(3, 6)} ${ten.slice(6)}` : p;
}
