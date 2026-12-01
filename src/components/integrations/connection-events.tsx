import Link from "next/link";
import type { schema } from "@/server/db";
import { timeAgo } from "@/lib/labels";

const STYLE: Record<string, string> = {
  lead: "bg-mint-soft text-brand-dark",
  duplicate: "bg-canvas text-slate-600",
  test: "bg-mint-soft text-brand-dark",
  confirmation: "bg-sand text-ink",
  failed: "bg-coral-soft text-coral-dark",
};
const LABEL: Record<string, string> = { lead: "New lead", duplicate: "Repeat", test: "Test", confirmation: "Action needed", failed: "Couldn't read" };

/** What arrived recently, so a company can see the connection working. */
export function ConnectionEvents({ events, empty }: { events: (typeof schema.leadConnectionEvents.$inferSelect)[]; empty: string }) {
  if (events.length === 0) return <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-sm text-slate-500">{empty}</p>;
  return (
    <ul className="divide-y divide-line rounded-lg border border-line">
      {events.map((e) => (
        <li key={e.id} className="px-3 py-2.5 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STYLE[e.outcome] ?? "bg-canvas"}`}>{LABEL[e.outcome] ?? e.outcome}</span>
            {e.leadId ? (
              <Link href={`/leads/${e.leadId}`} className="min-w-0 flex-1 truncate font-medium hover:text-brand">{e.summary}</Link>
            ) : (
              <span className={`min-w-0 flex-1 ${e.outcome === "confirmation" ? "font-semibold" : ""}`}>{e.summary}</span>
            )}
            <span className="text-xs text-slate-400">{timeAgo(e.createdAt)}</span>
          </div>
          {e.detail && (e.outcome === "confirmation" || e.outcome === "failed") && (
            <details className="mt-1.5" open={e.outcome === "confirmation"}>
              <summary className="cursor-pointer text-xs text-slate-500">{e.outcome === "confirmation" ? "Details" : "What arrived"}</summary>
              <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-canvas p-2 text-xs text-slate-600">{e.detail}</pre>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
