import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { PageHeader } from "@/components/ui";
import { seoSession } from "@/server/seo/access";
import { LANGUAGES, MARKETS, marketLabel } from "@/server/seo/dataforseo";
import { createProjectAction } from "./actions";
import { ProjectForm } from "./project-form";
import { Allowance, fmt } from "./ui";

export const metadata: Metadata = { title: "SEO" };

const TOOLS = [
  ["Keyword research", "What buyers and tenants type into Google, how often, and how hard it is to rank."],
  ["Rank tracking", "Where your pages sit on Google for the keywords you care about, checked every week."],
  ["Competitors", "Who you compete with on Google, and the keywords they win that you don't."],
  ["Backlinks", "The websites that link to you, and how strong your site looks to Google."],
  ["Site audit", "Broken pages, missing titles, thin content and slow pages, with what to fix."],
  ["AI visibility", "Whether Google's AI answers and ChatGPT mention you, and what they say."],
] as const;

export default async function SeoHome() {
  const s = await seoSession();
  const K = schema.seoKeywords;
  const projects = await db
    .select({
      p: schema.seoProjects,
      tracked: sql<number>`(select count(*)::int from ${K} where ${K.projectId} = ${schema.seoProjects.id})`,
      top10: sql<number>`(select count(*)::int from ${K} where ${K.projectId} = ${schema.seoProjects.id} and ${K.position} <= 10)`,
      avg: sql<number | null>`(select round(avg(${K.position}))::int from ${K} where ${K.projectId} = ${schema.seoProjects.id} and ${K.position} is not null)`,
    })
    .from(schema.seoProjects)
    .where(eq(schema.seoProjects.orgId, s.org.id))
    .orderBy(desc(schema.seoProjects.createdAt));

  return (
    <>
      <PageHeader title="SEO" subtitle="Get found on Google and in AI answers: keywords, rankings, competitors, backlinks, site health and AI visibility." />
      <Allowance orgId={s.org.id} />

      {projects.length > 0 && (
        <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map(({ p, tracked, top10, avg }) => (
            <Link key={p.id} href={`/seo/${p.id}`} className="card block p-5 transition hover:shadow-md">
              <p className="font-semibold">{p.name}</p>
              <p className="text-sm text-slate-500">
                {p.domain} · {marketLabel(p.locationCode)}
              </p>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-xl font-bold">{tracked}</p>
                  <p className="text-xs text-slate-500">Keywords</p>
                </div>
                <div>
                  <p className="text-xl font-bold">{top10}</p>
                  <p className="text-xs text-slate-500">On page 1</p>
                </div>
                <div>
                  <p className="text-xl font-bold">{fmt(avg)}</p>
                  <p className="text-xs text-slate-500">Avg position</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {s.manager ? (
        <section className="card mb-6 p-5">
          <h2 className="font-semibold">{projects.length ? "Add another website" : "Start with your website"}</h2>
          <p className="mb-4 mt-1 text-sm text-slate-500">One project per website. Choose the Google market your buyers search in (most Dubai agencies: United Arab Emirates, English).</p>
          <ProjectForm action={createProjectAction} markets={MARKETS} languages={LANGUAGES} submit="Create project" />
        </section>
      ) : (
        projects.length === 0 && <p className="card mb-6 p-5 text-sm text-slate-500">No websites yet. Ask an owner or manager to add your company&apos;s website.</p>
      )}

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {TOOLS.map(([t, d]) => (
          <div key={t} className="rounded-xl border border-line p-4">
            <p className="text-sm font-semibold">{t}</p>
            <p className="mt-1 text-sm text-slate-500">{d}</p>
          </div>
        ))}
      </section>
    </>
  );
}
