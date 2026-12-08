import { seoSession, projectOr404 } from "@/server/seo/access";
import { latestReport, type Speed } from "@/server/seo/tools";
import type { AuditResult, Severity } from "@/server/seo/audit";
import { RunButton } from "../../run-button";
import { Allowance, Empty, Stat, ago } from "../../ui";

const SEV: Record<Severity, { label: string; cls: string }> = {
  error: { label: "Fix now", cls: "bg-rose-50 text-rose-700" },
  warning: { label: "Should fix", cls: "bg-amber-50 text-amber-700" },
  notice: { label: "Nice to fix", cls: "bg-slate-100 text-slate-600" },
};

function Score({ label, n }: { label: string; n: number | null }) {
  const cls = n == null ? "text-slate-400" : n >= 90 ? "text-emerald-600" : n >= 50 ? "text-amber-600" : "text-coral-dark";
  return (
    <div className="text-center">
      <p className={`text-3xl font-bold ${cls}`}>{n ?? "–"}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}

export default async function AuditPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await seoSession();
  const p = await projectOr404(s.org.id, (await params).id);
  const home = `https://${p.domain}/`;
  const [audit, speed] = await Promise.all([latestReport<AuditResult>(s.org.id, "audit", p.domain), latestReport<Speed>(s.org.id, "speed", home)]);
  const a = audit?.data;
  const count = (sev: Severity) => a?.issues.filter((i) => i.severity === sev).reduce((n, i) => n + i.pages.length, 0) ?? 0;

  return (
    <>
      <Allowance orgId={s.org.id} />
      <section className="card mb-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Site audit</h2>
            <p className="text-sm text-slate-500">
              Reads up to 25 pages of {p.domain} the way Google does and lists what to fix. Free.{audit && ` Last run ${ago(audit.createdAt)}.`}
            </p>
          </div>
          <RunButton project={p.id} tool="audit" label={audit ? "Run again" : "Audit my site"} busyLabel="Reading your pages…" primary={!audit} />
        </div>
      </section>

      {a && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Site health" value={`${a.score}/100`} sub={`${a.pages.length} pages read`} />
            <Stat label="Fix now" value={String(count("error"))} sub="Problems on pages" />
            <Stat label="Should fix" value={String(count("warning"))} />
            <Stat label="Basics" value={[a.site.https ? "HTTPS ✓" : "No HTTPS", a.site.sitemap ? "Sitemap ✓" : "No sitemap", a.site.robots ? "robots ✓" : "No robots"].join(" · ")} />
          </div>
          <section className="card mb-6 overflow-hidden">
            <h2 className="border-b border-line px-5 py-4 font-semibold">What to fix</h2>
            {a.issues.length === 0 ? (
              <Empty>Nothing to fix on the pages we read. 🎉</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {a.issues.map((i) => (
                  <li key={i.code} className="px-5 py-4">
                    <details>
                      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SEV[i.severity].cls}`}>{SEV[i.severity].label}</span>
                        <span className="flex-1 text-sm font-semibold">{i.title}</span>
                        <span className="text-xs text-slate-500">
                          {i.pages.length} page{i.pages.length > 1 ? "s" : ""} ▾
                        </span>
                      </summary>
                      <p className="mt-2 text-sm text-slate-600">{i.fix}</p>
                      <ul className="mt-2 space-y-1">
                        {i.pages.slice(0, 25).map((u) => (
                          <li key={u} className="truncate text-xs">
                            <a href={u} target="_blank" rel="noreferrer" className="text-slate-500 hover:text-brand">
                              {u.replace(/^https?:\/\/(www\.)?/, "")}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <section className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Speed test (Google Lighthouse, on a phone)</h2>
            <p className="text-sm text-slate-500">How fast your home page loads on mobile, and Google&apos;s own suggestions.{speed && ` Last run ${ago(speed.createdAt)}.`}</p>
          </div>
          <RunButton project={p.id} tool="speed" arg={home} label={speed ? "Test again" : "Test my speed"} cost="about $0.01" busyLabel="Testing… about 30 seconds" primary={!speed} />
        </div>
        {speed && (
          <>
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Score label="Performance" n={speed.data.scores.performance} />
              <Score label="SEO" n={speed.data.scores.seo} />
              <Score label="Accessibility" n={speed.data.scores.accessibility} />
              <Score label="Best practices" n={speed.data.scores.bestPractices} />
            </div>
            {speed.data.metrics.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {speed.data.metrics.map((m) => (
                  <span key={m.label} className="pill">
                    {m.label}: <b>{m.value}</b>
                  </span>
                ))}
              </div>
            )}
            {speed.data.fixes.length > 0 && (
              <ul className="mt-5 space-y-3">
                {speed.data.fixes.map((f) => (
                  <li key={f.title} className="text-sm">
                    <p className="font-medium">{f.title}</p>
                    <p className="text-xs text-slate-500">{f.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </>
  );
}
