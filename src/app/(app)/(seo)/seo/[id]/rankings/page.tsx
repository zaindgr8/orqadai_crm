import { asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { seoSession, projectOr404 } from "@/server/seo/access";
import { Allowance, Empty, Move, Position, Sparkline, Stat, THEAD, TH, ago, fmt } from "../../ui";
import { AddKeywords, KeywordActions } from "./controls";

export default async function RankingsPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await seoSession();
  const p = await projectOr404(s.org.id, (await params).id);
  const K = schema.seoKeywords;
  const keywords = await db.select().from(K).where(eq(K.projectId, p.id)).orderBy(asc(K.position), desc(K.searchVolume), asc(K.keyword));
  const history = keywords.length
    ? await db
        .select({ keywordId: schema.seoRankChecks.keywordId, position: schema.seoRankChecks.position })
        .from(schema.seoRankChecks)
        .where(inArray(schema.seoRankChecks.keywordId, keywords.map((k) => k.id)))
        .orderBy(asc(schema.seoRankChecks.createdAt))
    : [];
  const byKeyword = new Map<string, number[]>();
  for (const h of history) byKeyword.set(h.keywordId, [...(byKeyword.get(h.keywordId) ?? []), h.position ?? 101].slice(-12));

  const ranked = keywords.filter((k) => k.position != null);
  const up = keywords.filter((k) => k.previousPosition != null && (k.position ?? 101) < k.previousPosition).length;
  const down = keywords.filter((k) => k.previousPosition != null && (k.position ?? 101) > k.previousPosition).length;
  const avg = ranked.length ? Math.round(ranked.reduce((a, k) => a + k.position!, 0) / ranked.length) : null;
  // Rough monthly visits: share of clicks by position on Google.
  const CTR = [0, 0.28, 0.15, 0.1, 0.07, 0.05, 0.04, 0.03, 0.025, 0.02, 0.018];
  const visits = ranked.reduce((a, k) => a + (k.searchVolume ?? 0) * (CTR[k.position!] ?? (k.position! <= 20 ? 0.01 : 0)), 0);

  return (
    <>
      <Allowance orgId={s.org.id} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Tracked keywords" value={String(keywords.length)} sub={`${ranked.length} in Google's top 100`} />
        <Stat label="On page 1" value={String(keywords.filter((k) => k.position != null && k.position <= 10).length)} sub={`Top 3: ${keywords.filter((k) => k.position != null && k.position <= 3).length}`} />
        <Stat label="Average position" value={fmt(avg)} sub={`▲ ${up} up · ▼ ${down} down since last check`} />
        <Stat label="Visits a month (estimate)" value={fmt(visits)} sub="From these keywords" />
      </div>

      <section className="card mb-6 p-5">
        <h2 className="font-semibold">Track keywords</h2>
        <p className="mb-3 mt-1 text-sm text-slate-500">We look each one up on Google (top 100 results) every week and keep the history. Or press Track in Keyword research.</p>
        <AddKeywords project={p.id} />
      </section>

      <section className="card overflow-hidden">
        {keywords.length === 0 ? (
          <Empty>No keywords tracked yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className={THEAD}>
                <tr>
                  <th className={`${TH} pl-5`}>Keyword</th>
                  <th className={`${TH} text-center`}>Position</th>
                  <th className={`${TH} text-center`}>Change</th>
                  <th className={`${TH} text-center`}>Best</th>
                  <th className={TH}>History</th>
                  <th className={`${TH} text-right`}>Searches</th>
                  <th className={TH}>Ranking page</th>
                  <th className={TH}>Checked</th>
                  <th className={`${TH} pr-5`} />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {keywords.map((k) => (
                  <tr key={k.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 pl-5 font-medium">{k.keyword}</td>
                    <td className="px-3 py-2 text-center">{k.checkedAt ? <Position n={k.position} /> : <span className="text-xs text-slate-400">checking…</span>}</td>
                    <td className="px-3 py-2 text-center">
                      <Move now={k.position} before={k.previousPosition} />
                    </td>
                    <td className="px-3 py-2 text-center text-xs text-slate-500">{k.bestPosition ?? "–"}</td>
                    <td className="px-3 py-2">
                      <Sparkline values={byKeyword.get(k.id) ?? []} invert />
                    </td>
                    <td className="px-3 py-2 text-right">{fmt(k.searchVolume)}</td>
                    <td className="max-w-[16rem] truncate px-3 py-2 text-xs text-slate-500">
                      {k.url ? (
                        <a href={k.url} target="_blank" rel="noreferrer" className="hover:text-brand">
                          {k.url.replace(/^https?:\/\/(www\.)?/, "")}
                        </a>
                      ) : (
                        "–"
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-500">{ago(k.checkedAt)}</td>
                    <td className="px-3 py-2 pr-5 text-right">
                      <KeywordActions project={p.id} id={k.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
