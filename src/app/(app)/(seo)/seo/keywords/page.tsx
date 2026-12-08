import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { PageHeader } from "@/components/ui";
import { findProject, seoSession } from "@/server/seo/access";
import { LANGUAGES, MARKETS, marketLabel } from "@/server/seo/dataforseo";
import { latestReport, reportKey, type KeywordRow } from "@/server/seo/tools";
import { TrackButton } from "../track-button";
import { Allowance, Difficulty, Empty, INTENT, Sparkline, THEAD, TH, ago, fmt } from "../ui";
import { KeywordSearch } from "./search-form";

export const metadata: Metadata = { title: "Keyword research" };

export default async function KeywordsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await seoSession();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const project = str("p") ? await findProject(s.org.id, str("p")) : null;
  const loc = Number(str("loc")) || project?.locationCode || 2784;
  const lang = str("lang") || project?.languageCode || "en";
  const q = str("q").trim().toLowerCase();
  const m = { locationCode: loc, languageCode: lang };

  const [report, recent, projects, tracked] = await Promise.all([
    q ? latestReport<{ seed: string; rows: KeywordRow[] }>(s.org.id, "keywords", reportKey(m, q)) : null,
    db
      .select({ input: schema.seoReports.input, createdAt: schema.seoReports.createdAt })
      .from(schema.seoReports)
      .where(and(eq(schema.seoReports.orgId, s.org.id), eq(schema.seoReports.kind, "keywords")))
      .orderBy(desc(schema.seoReports.createdAt))
      .limit(12),
    project ? [] : db.select({ id: schema.seoProjects.id, name: schema.seoProjects.name }).from(schema.seoProjects).where(eq(schema.seoProjects.orgId, s.org.id)),
    project ? db.select({ keyword: schema.seoKeywords.keyword }).from(schema.seoKeywords).where(eq(schema.seoKeywords.projectId, project.id)) : [],
  ]);
  const trackedSet = new Set(tracked.map((t) => t.keyword));
  const rows = report?.data.rows ?? [];
  const href = (extra: Record<string, string>) => `/seo/keywords?${new URLSearchParams({ ...(project ? { p: project.id } : {}), ...extra })}`;

  return (
    <>
      {project ? (
        <Link href={`/seo/${project.id}`} className="text-sm text-slate-500 hover:text-brand">
          ← {project.name}
        </Link>
      ) : null}
      <PageHeader title="Keyword research" subtitle="What people type into Google, how many search each month, and how hard it is to reach page 1." />
      <Allowance orgId={s.org.id} />
      <KeywordSearch key={`${q}|${loc}|${lang}`} q={q} loc={loc} lang={lang} project={project?.id} markets={MARKETS} languages={LANGUAGES} />

      {!project && projects.length > 0 && (
        <p className="mt-3 text-sm text-slate-500">
          To track keywords, open research from a website:{" "}
          {projects.map((p, i) => (
            <span key={p.id}>
              {i > 0 && " · "}
              <Link href={`/seo/keywords?p=${p.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className="text-brand hover:underline">
                {p.name}
              </Link>
            </span>
          ))}
        </p>
      )}

      {q && (
        <section className="card mt-6 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="font-semibold">&ldquo;{q}&rdquo;</h2>
              <p className="text-xs text-slate-500">
                Google {marketLabel(loc)} · {report ? `${rows.length} keywords · searched ${ago(report.createdAt)}` : "not searched yet in this market"}
              </p>
            </div>
            {project && rows.length > 0 && (
              <TrackButton
                project={project.id}
                keywords={rows.slice(0, 20).map((r) => r.keyword)}
                volumes={Object.fromEntries(rows.slice(0, 20).map((r) => [r.keyword, r.volume]))}
                label="Track the top 20"
              />
            )}
          </div>
          {!report ? (
            <Empty>Press Find keywords to search.</Empty>
          ) : rows.length === 0 ? (
            <Empty>No data for this keyword in this market. Try a shorter or broader phrase (e.g. &ldquo;dubai marina apartments&rdquo;).</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className={THEAD}>
                  <tr>
                    <th className={`${TH} pl-5`}>Keyword</th>
                    <th className={`${TH} text-right`}>Searches / month</th>
                    <th className={TH}>Last 12 months</th>
                    <th className={TH}>Difficulty</th>
                    <th className={TH}>Searcher is</th>
                    <th className={`${TH} text-right`}>Cost per click</th>
                    {project && <th className={`${TH} pr-5 text-right`}>Track</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r.keyword} className="hover:bg-slate-50">
                      <td className="px-3 py-2 pl-5">
                        <Link href={href({ q: r.keyword, loc: String(loc), lang })} className="font-medium hover:text-brand">
                          {r.keyword}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">{fmt(r.volume)}</td>
                      <td className="px-3 py-2">
                        <Sparkline values={r.trend} />
                      </td>
                      <td className="px-3 py-2">
                        <Difficulty n={r.difficulty} />
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-600">{r.intent ? (INTENT[r.intent] ?? r.intent) : "–"}</td>
                      <td className="px-3 py-2 text-right text-xs">{r.cpc != null ? `$${r.cpc.toFixed(2)}` : "–"}</td>
                      {project && (
                        <td className="px-3 py-2 pr-5 text-right">
                          <TrackButton project={project.id} keywords={[r.keyword]} volumes={{ [r.keyword]: r.volume }} tracked={trackedSet.has(r.keyword)} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {recent.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-semibold text-slate-500">Recent searches (open free)</h2>
          <div className="flex flex-wrap gap-2">
            {recent.map((r) => {
              const [kw, l, lg] = r.input.split("|");
              return (
                <Link key={r.input + r.createdAt.toISOString()} href={href({ q: kw, loc: l, lang: lg })} className="pill hover:border-coral/50">
                  {kw} <span className="text-slate-400">· {marketLabel(Number(l))}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
