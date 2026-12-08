import Link from "next/link";
import { seoSession, projectOr404 } from "@/server/seo/access";
import { latestReport, reportKey, type AiVisibility } from "@/server/seo/tools";
import { RunButton } from "../../run-button";
import { Allowance, Empty, Stat, ago, fmt } from "../../ui";

const PLATFORM = { google: "Google AI answers", chat_gpt: "ChatGPT" } as const;

export default async function AiPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mode?: string }> }) {
  const s = await seoSession();
  const p = await projectOr404(s.org.id, (await params).id);
  const mode = (await searchParams).mode === "brand" && p.brand ? "brand" : "domain";
  const target = mode === "brand" ? p.brand! : p.domain;
  const r = await latestReport<AiVisibility>(s.org.id, "ai", reportKey(p, mode, target));

  return (
    <>
      <Allowance orgId={s.org.id} />
      <section className="card mb-6 p-5">
        <h2 className="font-semibold">Do AI assistants recommend you?</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          More buyers now ask Google&apos;s AI answers and ChatGPT &ldquo;best agency for Dubai Marina?&rdquo; instead of clicking links. See how often they mention you, for which
          questions, and which sites they quote.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Link href={`/seo/${p.id}/ai`} className={`pill ${mode === "domain" ? "border-coral bg-peach/50 font-semibold" : ""}`}>
            Your website ({p.domain})
          </Link>
          {p.brand ? (
            <Link href={`/seo/${p.id}/ai?mode=brand`} className={`pill ${mode === "brand" ? "border-coral bg-peach/50 font-semibold" : ""}`}>
              Your brand name ({p.brand})
            </Link>
          ) : (
            <Link href={`/seo/${p.id}/settings`} className="text-xs text-brand hover:underline">
              Add your brand name to check it too
            </Link>
          )}
        </div>
        <div className="mt-4">
          <RunButton project={p.id} tool="ai" arg={mode} label={r ? "Refresh" : "Check AI visibility"} cost="about $0.25" primary={!r} />
          {r && <p className="mt-2 text-xs text-slate-500">Updated {ago(r.createdAt)}. ChatGPT data covers US English answers; Google AI answers use your project&apos;s market.</p>}
        </div>
      </section>

      {!r ? (
        <div className="card">
          <Empty>Not checked yet.</Empty>
        </div>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2">
            {r.data.platforms.map((pl) => (
              <Stat key={pl.platform} label={`Mentions in ${PLATFORM[pl.platform]}`} value={pl.error ? "–" : fmt(pl.mentions)} sub={pl.error ?? "AI answers that name you"} />
            ))}
          </div>
          {r.data.platforms.map((pl) => (
            <section key={pl.platform} className="card mb-6 overflow-hidden">
              <h2 className="border-b border-line px-5 py-4 font-semibold">Questions where {PLATFORM[pl.platform]} mentions you</h2>
              {pl.answers.length === 0 ? (
                <Empty>{pl.error ?? "No mentions found yet. Publish clear, factual pages (area guides, project pages, FAQs) and earn links from sites AI quotes."}</Empty>
              ) : (
                <ul className="divide-y divide-line">
                  {pl.answers.map((a, i) => (
                    <li key={i} className="px-5 py-4">
                      <details>
                        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3">
                          <span className="flex-1 text-sm font-semibold">{a.question || "(question not shown)"}</span>
                          {a.volume != null && <span className="text-xs text-slate-500">{fmt(a.volume)} asks / month</span>}
                        </summary>
                        <p className="mt-2 whitespace-pre-line text-sm text-slate-600">{a.answer}</p>
                        {a.sources.length > 0 && (
                          <p className="mt-2 text-xs text-slate-500">
                            Sources:{" "}
                            {a.sources.map((src, j) => (
                              <span key={src.url + j}>
                                {j > 0 && " · "}
                                <a href={src.url} target="_blank" rel="noreferrer nofollow" className={src.domain.endsWith(p.domain) ? "font-semibold text-brand" : "hover:text-brand"}>
                                  {src.domain || src.url}
                                </a>
                              </span>
                            ))}
                          </p>
                        )}
                      </details>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </>
      )}
    </>
  );
}
