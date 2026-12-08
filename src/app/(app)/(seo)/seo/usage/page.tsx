import type { Metadata } from "next";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { PageHeader } from "@/components/ui";
import { seoSession } from "@/server/seo/access";
import { budget, monthStart } from "@/server/seo/dataforseo";
import { Empty, Stat, THEAD, TH, usd } from "../ui";

export const metadata: Metadata = { title: "SEO data allowance" };

const LABEL: Record<string, string> = {
  "dataforseo_labs/google/keyword_suggestions/live": "Keyword research",
  "dataforseo_labs/google/related_keywords/live": "Keyword research (related)",
  "dataforseo_labs/google/ranked_keywords/live": "Rankings overview",
  "dataforseo_labs/google/domain_rank_overview/live": "Rankings overview",
  "dataforseo_labs/google/competitors_domain/live": "Competitors",
  "dataforseo_labs/google/domain_intersection/live": "Keyword gap",
  "serp/google/organic/live/regular": "Rank checks",
  "backlinks/summary/live": "Backlinks",
  "backlinks/referring_domains/live": "Backlinks",
  "backlinks/backlinks/live": "Backlinks",
  "ai_optimization/llm_mentions/search/live": "AI visibility",
  "on_page/lighthouse/live/json": "Speed test",
};

export default async function UsagePage() {
  const s = await seoSession();
  const U = schema.seoUsage;
  const [b, rows] = await Promise.all([
    budget(s.org.id),
    db
      .select({ endpoint: U.endpoint, calls: sql<number>`count(*)::int`, usd: sql<number>`sum(${U.costUsd})::float`, name: schema.users.name })
      .from(U)
      .leftJoin(schema.users, eq(schema.users.id, U.userId))
      .where(and(eq(U.orgId, s.org.id), gte(U.createdAt, monthStart())))
      .groupBy(U.endpoint, schema.users.name)
      .orderBy(desc(sql`sum(${U.costUsd})`)),
  ]);
  const byTool = new Map<string, { calls: number; usd: number; people: Set<string> }>();
  for (const r of rows) {
    const k = LABEL[r.endpoint] ?? r.endpoint;
    const v = byTool.get(k) ?? { calls: 0, usd: 0, people: new Set<string>() };
    v.calls += r.calls;
    v.usd += r.usd;
    v.people.add(r.name ?? "Weekly rank checks");
    byTool.set(k, v);
  }

  return (
    <>
      <PageHeader title="SEO data allowance" subtitle="Keyword, ranking, backlink and AI data is bought per search. Your company has a monthly allowance; it resets on the 1st." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Used this month" value={usd(b.spent)} />
        <Stat label="Monthly allowance" value={`$${b.limit}`} sub="Set by the Orqad AI team" />
        <Stat label="Left" value={usd(b.left)} />
      </div>
      <section className="card overflow-hidden">
        <h2 className="border-b border-line px-5 py-4 font-semibold">This month by tool</h2>
        {byTool.size === 0 ? (
          <Empty>Nothing used yet this month. Saved reports and the site audit are free.</Empty>
        ) : (
          <table className="w-full text-sm">
            <thead className={THEAD}>
              <tr>
                <th className={`${TH} pl-5`}>Tool</th>
                <th className={`${TH} text-right`}>Searches</th>
                <th className={TH}>By</th>
                <th className={`${TH} pr-5 text-right`}>Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[...byTool.entries()]
                .sort((a, b) => b[1].usd - a[1].usd)
                .map(([k, v]) => (
                  <tr key={k}>
                    <td className="px-3 py-2 pl-5 font-medium">{k}</td>
                    <td className="px-3 py-2 text-right">{v.calls}</td>
                    <td className="px-3 py-2 text-xs text-slate-500">{[...v.people].join(", ")}</td>
                    <td className="px-3 py-2 pr-5 text-right">{usd(v.usd)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
