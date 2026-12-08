import Link from "next/link";
import { budget, seoConfigured } from "@/server/seo/dataforseo";
import { nowMs } from "@/lib/labels";

export const fmt = (n: number | null | undefined) =>
  n == null ? "–" : n >= 10_000 ? `${(n / 1000).toFixed(n >= 100_000 ? 0 : 1)}k` : Math.round(n).toLocaleString("en");
export const usd = (n: number) => `$${n < 1 ? n.toFixed(3) : n.toFixed(2)}`;
export const ago = (d: Date | string | null | undefined) => {
  if (!d) return "never";
  const s = (nowMs() - new Date(d).getTime()) / 1000;
  if (s < 90) return "just now";
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129_600) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86_400)} days ago`;
};

/** How much of this month's SEO data allowance is left, and a warning if data isn't connected. */
export async function Allowance({ orgId }: { orgId: string }) {
  const b = await budget(orgId);
  const used = b.limit ? Math.min(100, (b.spent / b.limit) * 100) : 100;
  return (
    <div className="mb-6 space-y-3">
      {!seoConfigured() && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          SEO data isn&apos;t connected on this server yet, so searches won&apos;t run. The site audit works without it. (Orqad AI team: add DATAFORSEO_LOGIN and
          DATAFORSEO_PASSWORD.)
        </p>
      )}
      <Link href="/seo/usage" className="card flex items-center gap-4 px-4 py-3 hover:opacity-90">
        <span className="text-xs text-slate-500">Data allowance this month</span>
        <div className="h-2 flex-1 rounded-full bg-slate-100">
          <div className={`h-2 rounded-full ${used > 85 ? "bg-coral" : "bg-brand"}`} style={{ width: `${used}%` }} />
        </div>
        <span className="text-xs font-semibold">
          {usd(b.spent)} of ${b.limit}
        </span>
      </Link>
    </div>
  );
}

export function Position({ n }: { n: number | null | undefined }) {
  if (n == null) return <span className="text-xs text-slate-400">100+</span>;
  const cls = n <= 3 ? "bg-emerald-50 text-emerald-700" : n <= 10 ? "bg-sky-50 text-sky-700" : n <= 20 ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600";
  return <span className={`inline-block min-w-8 rounded-full px-2 py-0.5 text-center text-xs font-semibold ${cls}`}>{n}</span>;
}

/** Change since the last check: a lower position number is better. */
export function Move({ now, before }: { now: number | null; before: number | null }) {
  if (before == null && now == null) return <span className="text-slate-300">–</span>;
  if (before == null) return <span className="text-xs text-brand-dark">new</span>;
  const d = before - (now ?? 101);
  if (d === 0) return <span className="text-slate-300">–</span>;
  return (
    <span className={`text-xs font-semibold ${d > 0 ? "text-emerald-600" : "text-coral-dark"}`}>
      {d > 0 ? "▲" : "▼"} {Math.abs(d)}
    </span>
  );
}

export function Difficulty({ n }: { n: number | null }) {
  if (n == null) return <span className="text-slate-300">–</span>;
  const [label, cls] = n < 30 ? ["Easy", "text-emerald-600"] : n < 60 ? ["Medium", "text-amber-600"] : ["Hard", "text-coral-dark"];
  return (
    <span className={`text-xs font-semibold ${cls}`}>
      {n} · {label}
    </span>
  );
}

export function Sparkline({ values, invert = false }: { values: number[]; invert?: boolean }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values);
  const span = Math.max(1, max - min);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 60},${(invert ? ((v - min) / span) * 20 : 20 - ((v - min) / span) * 20) + 2}`);
  return (
    <svg viewBox="0 0 60 24" className="h-6 w-16" aria-hidden>
      <polyline points={pts.join(" ")} fill="none" stroke="currentColor" strokeWidth="1.5" className="text-brand" />
    </svg>
  );
}

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {sub && <p className="text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-8 text-center text-sm text-slate-500">{children}</p>;
}

export const INTENT: Record<string, string> = { commercial: "Comparing", transactional: "Ready to act", informational: "Learning", navigational: "Looking for a site" };

export const TH = "px-3 py-2 font-medium";
export const THEAD = "bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500";
