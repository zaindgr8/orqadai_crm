import { seoSession, projectOr404 } from "@/server/seo/access";
import { latestReport, type Backlinks } from "@/server/seo/tools";
import { RunButton } from "../../run-button";
import { Allowance, Empty, Stat, THEAD, TH, ago, fmt } from "../../ui";

const day = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "–");

export default async function BacklinksPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await seoSession();
  const p = await projectOr404(s.org.id, (await params).id);
  const r = await latestReport<Backlinks>(s.org.id, "backlinks", p.domain);
  const b = r?.data;

  return (
    <>
      <Allowance orgId={s.org.id} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-slate-500">
          Links from other websites are how Google judges trust. More links from strong, relevant sites (news, developers, property guides) lift every page.
          {r && ` Updated ${ago(r.createdAt)}.`}
        </p>
        <RunButton project={p.id} tool="backlinks" label={r ? "Refresh" : "Check my backlinks"} cost="about $0.10" primary={!r} />
      </div>

      {!b ? (
        <div className="card">
          <Empty>Not checked yet.</Empty>
        </div>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Websites linking to you" value={fmt(b.referringDomains)} sub={b.nofollowDomains != null ? `${fmt(b.nofollowDomains)} with nofollow links only` : undefined} />
            <Stat label="Links in total" value={fmt(b.backlinks)} />
            <Stat label="Site strength (0–1000)" value={fmt(b.rank)} sub="Higher is stronger" />
            <Stat label="Spam score" value={b.spamScore != null ? `${b.spamScore}%` : "–"} sub={b.brokenBacklinks ? `${fmt(b.brokenBacklinks)} links point to broken pages` : "Lower is better"} />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <section className="card overflow-hidden">
              <h2 className="border-b border-line px-5 py-4 font-semibold">Strongest websites linking to you</h2>
              {b.domains.length === 0 ? (
                <Empty>No links found yet.</Empty>
              ) : (
                <table className="w-full text-sm">
                  <thead className={THEAD}>
                    <tr>
                      <th className={`${TH} pl-5`}>Website</th>
                      <th className={`${TH} text-right`}>Strength</th>
                      <th className={`${TH} text-right`}>Links</th>
                      <th className={`${TH} pr-5`}>Since</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {b.domains.map((d) => (
                      <tr key={d.domain}>
                        <td className="px-3 py-2 pl-5 font-medium">{d.domain}</td>
                        <td className="px-3 py-2 text-right">{fmt(d.rank)}</td>
                        <td className="px-3 py-2 text-right">{fmt(d.backlinks)}</td>
                        <td className="px-3 py-2 pr-5 text-xs text-slate-500">{day(d.firstSeen)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="card overflow-hidden">
              <h2 className="border-b border-line px-5 py-4 font-semibold">Best link from each website</h2>
              {b.links.length === 0 ? (
                <Empty>No links found yet.</Empty>
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {b.links.map((l) => (
                    <li key={l.from + l.to} className="px-5 py-3">
                      <a href={l.from} target="_blank" rel="noreferrer nofollow" className="block truncate font-medium hover:text-brand">
                        {l.from.replace(/^https?:\/\/(www\.)?/, "")}
                      </a>
                      <p className="truncate text-xs text-slate-500">
                        → {l.to.replace(/^https?:\/\/(www\.)?/, "")} · &ldquo;{l.anchor || "no text"}&rdquo; · {l.dofollow ? "follow" : "nofollow"} · {day(l.firstSeen)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
