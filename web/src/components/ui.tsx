import Link from "next/link";

/** Brand mark: a heavy lowercase "h" on cobalt, with a hi-vis "road marker" square. */
export const MARK_PATH = "M112 96H196V214C218 190 248 178 282 178C332 178 360 212 360 268V416H276V284C276 258 264 246 242 246C216 246 196 264 196 292V416H112Z";

export function Mark({ className = "h-8 w-8", light = false }: { className?: string; light?: boolean }) {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden>
      <rect width="512" height="512" rx="120" fill={light ? "#fff" : "#0A4BF0"} />
      <path d={MARK_PATH} fill={light ? "#0A4BF0" : "#fff"} />
      <rect x="380" y="360" width="56" height="56" rx="12" fill="#EFE33A" />
    </svg>
  );
}

/** Wordmark: "haulkit" in heavy Archivo, the i dotted with a hi-vis square. */
export function Wordmark({ className = "text-[26px]", light = false }: { className?: string; light?: boolean }) {
  return (
    <span role="img" aria-label="haulkit" className={`font-display font-black lowercase leading-none tracking-[-0.06em] ${light ? "text-white" : "text-ink"} ${className}`}>
      haulk
      <span className="relative inline-block">
        <span className="relative">i</span>
        <span className="absolute left-1/2 top-[0.02em] h-[0.2em] w-[0.2em] -translate-x-1/2 rounded-[0.04em] bg-hivis" />
      </span>
      t
    </span>
  );
}

export function Logo({ className = "", light = false, size = "md" }: { className?: string; light?: boolean; size?: "sm" | "md" | "lg" }) {
  const m = { sm: "h-7 w-7", md: "h-9 w-9", lg: "h-11 w-11" }[size];
  const w = { sm: "text-[22px]", md: "text-[28px]", lg: "text-[34px]" }[size];
  return (
    <Link href="/" className={`inline-flex items-center gap-2.5 ${className}`} aria-label="Haulkit home">
      <Mark className={m} light={light} />
      <Wordmark className={w} light={light} />
    </Link>
  );
}

type IconProps = { className?: string };
const base = "fill-none stroke-current";
const sw = { strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export const Icon = {
  Camera: ({ className = "h-6 w-6" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13.5" r="3.5" /></svg>
  ),
  Mic: ({ className = "h-6 w-6" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
  ),
  Doc: ({ className = "h-6 w-6" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z" /><path d="M14 3v4h4M9 12h6M9 16h4" /></svg>
  ),
  Clock: ({ className = "h-6 w-6" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
  ),
  Keyboard: ({ className = "h-6 w-6" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></svg>
  ),
  Upload: ({ className = "h-6 w-6" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M12 15V4M7 9l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" /></svg>
  ),
  Logout: ({ className = "h-5 w-5" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M15 4h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-3M10 8l-4 4 4 4M6 12h10" /></svg>
  ),
  Check: ({ className = "h-6 w-6" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  ),
  X: ({ className = "h-6 w-6" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M6 6l12 12M18 6L6 18" /></svg>
  ),
  Plus: ({ className = "h-5 w-5" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M12 5v14M5 12h14" /></svg>
  ),
  Arrow: ({ className = "h-5 w-5" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
  ),
  Truck: ({ className = "h-5 w-5" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M2 6h11v10H2zM13 9h4l4 4v3h-8" /><circle cx="6" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></svg>
  ),
  Home: ({ className = "h-5 w-5" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>
  ),
  Receipt: ({ className = "h-5 w-5" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg>
  ),
  Map: ({ className = "h-5 w-5" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z" /><path d="M9 4v14M15 6v14" /></svg>
  ),
  Bell: ({ className = "h-5 w-5" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9zM10 20a2 2 0 0 0 4 0" /></svg>
  ),
  Users: ({ className = "h-5 w-5" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></svg>
  ),
  Shield: ({ className = "h-5 w-5" }: IconProps) => (
    <svg viewBox="0 0 24 24" className={`${base} ${className}`} {...sw}><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>
  ),
};

export function money(n: number | null | undefined) {
  if (n === null || n === undefined) return "—";
  return n.toLocaleString("en-CA", { style: "currency", currency: "CAD" });
}

export function daysUntil(iso: string) {
  const d = new Date(iso + "T00:00:00");
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - now.getTime()) / 86_400_000);
}

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso.length === 10 ? iso + "T00:00:00" : iso).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
}

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-amber-50 text-amber-700",
  pending: "bg-amber-50 text-amber-700",
  needs_confirm: "bg-amber-50 text-amber-700",
  confirmed: "bg-cobalt-50 text-cobalt-700",
  needs_review: "bg-orange-50 text-orange-700",
  in_review: "bg-orange-50 text-orange-700",
  approved: "bg-emerald-50 text-emerald-700",
  reviewed: "bg-emerald-50 text-emerald-700",
  filed: "bg-emerald-50 text-emerald-700",
  rejected: "bg-zinc-100 text-zinc-500",
  answered: "bg-emerald-50 text-emerald-700",
  queued: "bg-zinc-100 text-zinc-600",
  processing: "bg-zinc-100 text-zinc-600",
};
const STATUS_LABEL: Record<string, string> = {
  draft: "Awaiting driver", needs_confirm: "Awaiting driver", confirmed: "Confirmed", needs_review: "In review",
  in_review: "In review", approved: "Approved", reviewed: "Reviewed", filed: "Filed", rejected: "Rejected",
  answered: "Answered", queued: "Queued", processing: "Reading",
};

export function StatusChip({ status, label }: { status: string; label?: string }) {
  return <span className={`chip ${STATUS_STYLE[status] || "bg-zinc-100 text-zinc-600"}`}>{label || STATUS_LABEL[status] || status}</span>;
}

export function ExpiryChip({ iso }: { iso: string | null }) {
  if (!iso) return <span className="chip bg-zinc-100 text-zinc-500">No expiry</span>;
  const d = daysUntil(iso);
  const cls = d < 0 ? "bg-red-50 text-red-700" : d <= 7 ? "bg-red-50 text-red-700" : d <= 30 ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700";
  const label = d < 0 ? `Expired ${-d}d ago` : d === 0 ? "Expires today" : `${d} days`;
  return <span className={`chip ${cls}`}>{label}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-sm text-ink-soft">{children}</div>;
}

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`animate-spin ${className}`} aria-hidden>
      <circle cx="12" cy="12" r="9" className="fill-none stroke-current opacity-20" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" className="fill-none stroke-current" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
