import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { seoSession, projectOr404 } from "@/server/seo/access";
import { latestReport, reportKey, type Overview } from "@/server/seo/tools";
import type { AuditResult } from "@/server/seo/audit";
import { RunButton } from "../run-button";
import { TrackButton } from "../track-button";
import { Allowance, Empty, Position, Stat, THEAD, TH, ago, fmt } from "../ui";

export default async function ProjectOverview({ params }: { params: Promise<{ id: string }> }) {
  const s = await seoSession();
  const p = await projectOr404(s.org.id, (await params).id);
  const [overview, audit, tracked] = await Promise.all([
    latestReport<Overview>(s.org.id, "overview", reportKey(p, p.domain)),
    latestReport<AuditResult>(s.org.id, "audit", p.domain),
    db.select().from(schema.seoKeywords).where(eq(schema.seoKeywords.projectId, p.id)).orderBy(asc(schema.seoKeywords.position)),
  ]);
  const trackedSet = new Set(tracked.map((k) => k.keyword));
  const o = overview?.data;
  const onPage1 = tracked.filter((k) => k.position != null && k.position <= 10).length;

  return (
    <>
      <Allowance orgId={s.org.id} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Keywords you rank for" value={fmt(o?.keywords)} sub={o ? `Top 10: ${fmt(o.top10)} · Top 3: ${fmt(o.top3)}` : "Run the overview"} />
        <Stat label="Visits a month from Google (estimate)" value={fmt(o?.traffic)} />
        <Stat label="Tracked keywords on page 1" value={`${onPage1} of ${tracked.length}`} sub={tracked.length ? undefined : "Track keywords in Rankings"} />
        <Stat label="Site health" value={audit ? `${audit.data.score}/100` : "–"} sub={audit ? `${audit.data.issues.length} kinds of issue · ${ago(audit.createdAt)}` : "Run a free site audit"} />
      </div>

      <section className="card mb-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-semibold">What you rank for on Google</h2>
            <p className="text-xs text-slate-500">{overview ? `Updated ${ago(overview.createdAt)}` : "Your top keywords, positions and the pages that rank."}</p>
          </div>
          <RunButton project={p.id} tool="overview" label={overview ? "Refresh" : "Show my rankings"} cost="about $0.03" primary={!overview} />
        </div>
        {!o ? (
          <Empty>Not run yet.</Empty>
        ) : o.ranked.length === 0 ? (
          <Empty>Google doesn&apos;t show {p.domain} for any keyword in this market yet. Start with Keyword research to find ones to target.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className={THEAD}>
                <tr>
                  <th className={`${TH} pl-5`}>Keyword</th>
                  <th className={`${TH} text-right`}>Searches / month</th>
                  <th className={`${TH} text-center`}>Position</th>
                  <th className={TH}>Page</th>
                  <th className={`${TH} pr-5 text-right`}>Track</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {o.ranked.slice(0, 50).map((r) => (
                  <tr key={r.keyword} className="hover:bg-slate-50">
                    <td className="px-3 py-2 pl-5 font-medium">{r.keyword}</td>
                    <td className="px-3 py-2 text-right">{fmt(r.volume)}</td>
                    <td className="px-3 py-2 text-center">
                      <Position n={r.position} />
                    </td>
                    <td className="max-w-xs truncate px-3 py-2 text-xs text-slate-500">{r.url?.replace(/^https?:\/\/(www\.)?/, "")}</td>
                    <td className="px-3 py-2 pr-5 text-right">
                      <TrackButton project={p.id} keywords={[r.keyword]} volumes={{ [r.keyword]: r.volume }} tracked={trackedSet.has(r.keyword)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          [`/seo/keywords?p=${p.id}`, "Find keywords to target", "Search volume and difficulty for anything buyers might type."],
          [`/seo/${p.id}/competitors`, "See who you compete with", "And the keywords they win that you don't."],
          [`/seo/${p.id}/ai`, "Check AI visibility", "Do Google's AI answers and ChatGPT mention you?"],
        ].map(([href, t, d]) => (
          <Link key={href} href={href} className="rounded-xl border border-line p-4 hover:border-coral/50">
            <p className="text-sm font-semibold">{t} →</p>
            <p className="mt-1 text-sm text-slate-500">{d}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
