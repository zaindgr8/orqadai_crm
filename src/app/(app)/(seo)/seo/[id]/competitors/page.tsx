import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { seoSession, projectOr404 } from "@/server/seo/access";
import { cleanDomain } from "@/server/seo/dataforseo";
import { latestReport, reportKey, type CompetitorRow, type GapRow } from "@/server/seo/tools";
import { RunButton } from "../../run-button";
import { TrackButton } from "../../track-button";
import { Allowance, Difficulty, Empty, Position, THEAD, TH, ago, fmt } from "../../ui";
import { AddCompetitor } from "./add-competitor";

export default async function CompetitorsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ rival?: string }> }) {
  const s = await seoSession();
  const p = await projectOr404(s.org.id, (await params).id);
  const rival = cleanDomain((await searchParams).rival ?? p.competitors[0] ?? "");
  const [found, gap, tracked] = await Promise.all([
    latestReport<{ rows: CompetitorRow[] }>(s.org.id, "competitors", reportKey(p, p.domain)),
    rival ? latestReport<{ rows: GapRow[] }>(s.org.id, "gap", reportKey(p, p.domain, rival)) : null,
    db.select({ keyword: schema.seoKeywords.keyword }).from(schema.seoKeywords).where(eq(schema.seoKeywords.projectId, p.id)),
  ]);
  const trackedSet = new Set(tracked.map((t) => t.keyword));
  const rivals = [...new Set([...p.competitors, ...(rival ? [rival] : [])])];

  return (
    <>
      <Allowance orgId={s.org.id} />

      <section className="card mb-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-semibold">Who you compete with on Google</h2>
            <p className="text-xs text-slate-500">
              {found ? `Sites ranking for the same keywords as ${p.domain} · ${ago(found.createdAt)}` : "Sites ranking for the same keywords as you (big portals left out)."}
            </p>
          </div>
          <RunButton project={p.id} tool="competitors" label={found ? "Refresh" : "Find my competitors"} cost="about $0.02" primary={!found} />
        </div>
        {!found ? (
          <Empty>Not run yet.</Empty>
        ) : found.data.rows.length === 0 ? (
          <Empty>No competitors found yet: {p.domain} needs to rank for a few keywords first.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className={THEAD}>
                <tr>
                  <th className={`${TH} pl-5`}>Website</th>
                  <th className={`${TH} text-right`}>Keywords in common</th>
                  <th className={`${TH} text-right`}>Their avg position</th>
                  <th className={`${TH} text-right`}>Their keywords</th>
                  <th className={`${TH} text-right`}>Their visits / month</th>
                  <th className={`${TH} pr-5 text-right`}>Competitor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {found.data.rows.map((r) => (
                  <tr key={r.domain} className="hover:bg-slate-50">
                    <td className="px-3 py-2 pl-5">
                      <Link href={`/seo/${p.id}/competitors?rival=${r.domain}`} className="font-medium hover:text-brand">
                        {r.domain}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-right">{fmt(r.shared)}</td>
                    <td className="px-3 py-2 text-right">{fmt(r.avgPosition)}</td>
                    <td className="px-3 py-2 text-right">{fmt(r.keywords)}</td>
                    <td className="px-3 py-2 text-right">{fmt(r.traffic)}</td>
                    <td className="px-3 py-2 pr-5 text-right">
                      <AddCompetitor project={p.id} domain={r.domain} added={p.competitors.includes(r.domain)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-semibold">Keyword gap: what they win that you don&apos;t</h2>
          <p className="text-xs text-slate-500">Keywords a competitor ranks for on Google where {p.domain} doesn&apos;t show at all. Your quickest content ideas.</p>
          {rivals.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {rivals.map((r) => (
                <Link key={r} href={`/seo/${p.id}/competitors?rival=${r}`} className={`pill ${r === rival ? "border-coral bg-peach/50 font-semibold" : ""}`}>
                  {r}
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">Add competitors above or in Settings.</p>
          )}
        </div>
        {rival && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <p className="text-sm">
                {rival} vs {p.domain}
                {gap && <span className="text-xs text-slate-500"> · {ago(gap.createdAt)}</span>}
              </p>
              <RunButton project={p.id} tool="gap" arg={rival} label={gap ? "Refresh" : "Compare"} cost="about $0.03" primary={!gap} />
            </div>
            {gap &&
              (gap.data.rows.length === 0 ? (
                <Empty>No gap found: you show up for everything {rival} ranks for.</Empty>
              ) : (
                <div className="overflow-x-auto border-t border-line">
                  <table className="w-full text-sm">
                    <thead className={THEAD}>
                      <tr>
                        <th className={`${TH} pl-5`}>Keyword</th>
                        <th className={`${TH} text-right`}>Searches / month</th>
                        <th className={TH}>Difficulty</th>
                        <th className={`${TH} text-center`}>Their position</th>
                        <th className={TH}>Their page</th>
                        <th className={`${TH} pr-5 text-right`}>Track</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {gap.data.rows.map((r) => (
                        <tr key={r.keyword} className="hover:bg-slate-50">
                          <td className="px-3 py-2 pl-5 font-medium">{r.keyword}</td>
                          <td className="px-3 py-2 text-right">{fmt(r.volume)}</td>
                          <td className="px-3 py-2">
                            <Difficulty n={r.difficulty} />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <Position n={r.theirPosition} />
                          </td>
                          <td className="max-w-xs truncate px-3 py-2 text-xs text-slate-500">{r.theirUrl?.replace(/^https?:\/\/(www\.)?/, "")}</td>
                          <td className="px-3 py-2 pr-5 text-right">
                            <TrackButton project={p.id} keywords={[r.keyword]} volumes={{ [r.keyword]: r.volume }} tracked={trackedSet.has(r.keyword)} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
          </>
        )}
      </section>
    </>
  );
}
