import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, notInArray } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth";
import { leadScope } from "@/server/leads/access";
import {
  areaName,
  bedsLabel,
  getReellyKey,
  handoverLabel,
  paymentPlanSummary,
  paymentSplit,
  projectGallery,
  ReellyError,
  reellyProject,
  regionName,
  type ReellyProjectDetail,
} from "@/server/reelly";
import { formatBudget, formatMoney, STATUS_LABELS } from "@/lib/labels";
import { StatusBadge } from "@/components/ui";
import { OffplanMap } from "../offplan-map";
import { importReellyProjectAction } from "../actions";

export const metadata: Metadata = { title: "Off-plan project" };

export default async function OffplanProjectPage({ params }: PageProps<"/offplan/[id]">) {
  const session = await requireUser();
  const { id } = await params;
  const reellyId = Number(id);
  if (!Number.isInteger(reellyId) || reellyId <= 0) notFound();
  const conn = await getReellyKey(session.org.id);
  if (!conn) notFound();

  let p: ReellyProjectDetail;
  try {
    p = await reellyProject(conn.key, reellyId);
  } catch (e) {
    if (e instanceof ReellyError && e.status === 404) notFound();
    throw e;
  }
  const currency = session.org.currency;

  // Open buyers whose budget reaches this project's starting price (and whose bedrooms fit, if given).
  const L = schema.leads;
  const area = areaName(p);
  const candidates = await db
    .select()
    .from(L)
    .where(and(leadScope(session), notInArray(L.status, ["won", "lost"]), eq(L.purpose, "buy")))
    .orderBy(desc(L.score))
    .limit(300);
  const matches = candidates
    .map((l) => {
      const budget = l.budgetMax ?? l.budgetMin;
      if (p.min_price && budget && budget < p.min_price * 0.9) return null;
      if (l.bedrooms != null && p.min_bedrooms != null && (l.bedrooms < Math.floor(p.min_bedrooms) || l.bedrooms > Math.ceil(p.max_bedrooms ?? p.min_bedrooms))) return null;
      const areaHit = !!l.area && [area, p.location?.sector, regionName(p)].some((a) => a && l.area!.toLowerCase().includes(a.toLowerCase().split(" ")[0]));
      return { l, rank: (budget ? 30 : 0) + (areaHit ? 40 : 0) + (l.bedrooms != null ? 10 : 0) + l.score / 5, areaHit };
    })
    .filter((x): x is NonNullable<typeof x> => !!x && x.rank >= 30)
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 8);

  const plan = p.payment_plans?.[0];
  const gallery = projectGallery(p);
  const pitch = [
    `*${p.name}* by ${p.developer ?? "the developer"}, ${area}`,
    p.min_price ? `Starting from ${formatMoney(p.min_price, "AED")}` : null,
    bedsLabel(p.min_bedrooms, p.max_bedrooms),
    `Handover ${handoverLabel(p)}`,
    plan ? `Payment plan ${paymentSplit(plan) ?? ""}: ${paymentPlanSummary(plan).slice(0, 4).join(", ")}` : null,
    p.marketing_brochure ? `Brochure: ${p.marketing_brochure}` : null,
  ]
    .filter(Boolean)
    .join("\n");
  const wa = (phone?: string | null, name?: string) => `https://wa.me/${phone ?? ""}?text=${encodeURIComponent(`${name ? `Hi ${name.split(" ")[0]}, ` : ""}this new launch fits what you are looking for:\n\n${pitch}`)}`;

  return (
    <>
      <Link href="/offplan" className="text-sm text-slate-500 hover:text-ink">← Off-plan</Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold">{p.name}</h1>
            {p.sale_status_display && <span className="rounded-full bg-mint-soft px-2 py-0.5 text-xs font-semibold text-brand-dark">{p.sale_status_display}</span>}
            {p.construction_status_display && <span className="rounded-full bg-sand px-2 py-0.5 text-xs font-medium">{p.construction_status_display}</span>}
          </div>
          <p className="mt-1 text-sm text-slate-500">{area}, {regionName(p)}{p.developer ? ` · by ${p.developer}` : ""} · handover {handoverLabel(p)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={wa()} target="_blank" rel="noreferrer" className="btn-secondary">Share on WhatsApp</a>
          {p.marketing_brochure && <a href={p.marketing_brochure} target="_blank" rel="noreferrer" className="btn-secondary">Developer brochure</a>}
          <Link href={`/offplan/${p.id}/brochure`} className="btn-secondary">Create my brochure</Link>
          <form action={importReellyProjectAction.bind(null, p.id)}>
            <button className="btn-primary">Add to my projects</button>
          </form>
        </div>
      </div>

      {gallery.length > 0 && (
        <div className="mt-5 grid h-64 grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-xl md:h-80">
          {gallery.map((g, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={g} src={g} alt="" loading={i ? "lazy" : "eager"} className={`h-full w-full bg-canvas object-cover ${i === 0 ? "col-span-2 row-span-2" : ""}`} />
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <section className="card grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
            <Fact label="Price" value={p.min_price ? `${formatMoney(p.min_price, currency)}${p.max_price && p.max_price !== p.min_price ? ` – ${formatMoney(p.max_price, currency).replace(`${currency} `, "")}` : ""}` : "On request"} />
            <Fact label="Size" value={p.min_size ? `${Math.round(p.min_size).toLocaleString()}${p.max_size && Math.round(p.max_size) !== Math.round(p.min_size) ? `–${Math.round(p.max_size).toLocaleString()}` : ""} ft²` : "—"} />
            <Fact label="Bedrooms" value={bedsLabel(p.min_bedrooms, p.max_bedrooms) ?? "—"} />
            <Fact label="Price per ft²" value={p.min_price && p.min_size ? formatMoney(Math.round(p.min_price / p.min_size), currency) : "—"} />
            <Fact label="Unit types" value={(p.available_unit_types_display ?? []).join(", ") || "—"} />
            <Fact label="Construction" value={p.readiness_progress != null ? `${Math.round(p.readiness_progress)}% built` : (p.construction_status_display ?? "—")} />
            <Fact label="Service charge" value={p.service_charge ?? "—"} />
            <Fact label="Furnishing" value={p.furnishing_display ?? "—"} />
            {p.escrow_number && <Fact label="Escrow account" value={p.escrow_number} />}
            {p.post_handover && <Fact label="Post-handover plan" value="Yes" />}
          </section>

          {(p.payment_plans?.length ?? 0) > 0 && (
            <section className="card p-5">
              <h2 className="mb-3 font-semibold">Payment plans</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {p.payment_plans!.map((pl) => (
                  <div key={pl.id} className="rounded-lg border border-line p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{pl.name || "Payment plan"}</p>
                      {paymentSplit(pl) && <span className="rounded-full bg-sand px-2 py-0.5 text-xs font-semibold tabular-nums">{paymentSplit(pl)}</span>}
                    </div>
                    <ul className="space-y-1 text-sm text-slate-600">
                      {paymentPlanSummary(pl).map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {(p.typical_units?.length ?? 0) > 0 && (
            <section className="card overflow-x-auto p-5">
              <h2 className="mb-3 font-semibold">Unit types and prices</h2>
              <table className="w-full min-w-[480px] text-sm">
                <thead className="text-left text-[11px] uppercase tracking-wide text-slate-400">
                  <tr><th className="pb-2 font-medium">Bedrooms</th><th className="pb-2 font-medium">Size (ft²)</th><th className="pb-2 text-right font-medium">Price</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {p.typical_units!.map((u, i) => (
                    <tr key={i}>
                      <td className="py-2">{u.bedrooms === 0 ? "Studio" : `${u.bedrooms ?? "—"} bed`}{u.unit_type ? ` ${u.unit_type}` : ""}</td>
                      <td className="py-2 tabular-nums">{range(u.from_size_sqft, u.to_size_sqft, (n) => Math.round(n).toLocaleString())}</td>
                      <td className="py-2 text-right tabular-nums">{range(u.from_price_aed, u.to_price_aed, (n) => formatMoney(n, currency))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {(p.overview || p.short_description) && (
            <section className="card p-5">
              <h2 className="mb-3 font-semibold">About the project</h2>
              <div className="space-y-2 text-sm leading-relaxed text-slate-700">
                {(p.overview ?? p.short_description ?? "").split(/\n+/).filter((x) => x.trim()).map((line, i) =>
                  /^#+\s/.test(line) ? <p key={i} className="pt-2 font-semibold text-ink">{line.replace(/^#+\s*/, "")}</p> : <p key={i}>{line.replace(/^[-*]\s*/, "• ")}</p>,
                )}
              </div>
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-6">
          <section className="card p-5">
            <h2 className="font-semibold">Leads that fit</h2>
            <p className="mb-3 text-xs text-slate-500">Open buyers whose budget and bedrooms match. Send each one the project on WhatsApp.</p>
            {matches.length === 0 ? (
              <p className="text-sm text-slate-500">No open buyers match this budget yet.</p>
            ) : (
              <ul className="space-y-3">
                {matches.map(({ l, areaHit }) => (
                  <li key={l.id} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/leads/${l.id}`} className="block truncate text-sm font-medium hover:underline">{l.name}</Link>
                      <p className="text-xs text-slate-500">
                        {formatBudget(l.budgetMin, l.budgetMax, currency)}
                        {l.bedrooms != null ? ` · ${l.bedrooms} bed` : ""}
                        {areaHit ? ` · wants ${l.area}` : ""}
                      </p>
                      <span className="mt-1 inline-block"><StatusBadge status={l.status} /></span>
                    </div>
                    {l.phone && (
                      <a href={wa(l.phone, l.name)} target="_blank" rel="noreferrer" className="btn-secondary h-8 shrink-0 px-2 text-xs" title={`Send to ${l.name} (${STATUS_LABELS[l.status]})`}>WhatsApp</a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {p.location?.latitude && p.location?.longitude && (
            <section className="card space-y-3 p-5">
              <h2 className="font-semibold">Location</h2>
              <OffplanMap single height="aspect-[4/3]" pins={[{ id: p.id, name: p.name, lat: p.location.latitude, lng: p.location.longitude, band: null }]} />
              {(p.project_map_points?.length ?? 0) > 0 && (
                <ul className="space-y-1 text-sm">
                  {p.project_map_points!.slice(0, 8).map((m, i) => (
                    <li key={i} className="flex justify-between gap-2"><span className="truncate text-slate-600">{m.map_point_name}</span><span className="shrink-0 tabular-nums text-slate-500">{m.distance != null ? `${m.distance} km` : ""}{m.time != null ? ` · ${Math.round(m.time)} min` : ""}</span></li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {(p.floor_plans?.length ?? 0) > 0 && (
            <section className="card p-5">
              <h2 className="mb-3 font-semibold">Documents</h2>
              <ul className="space-y-1.5 text-sm">
                {p.marketing_brochure && <li><a href={p.marketing_brochure} target="_blank" rel="noreferrer" className="text-brand hover:underline">Marketing brochure</a></li>}
                {p.floor_plans!.map((f, i) => <li key={i}><a href={f.file} target="_blank" rel="noreferrer" className="text-brand hover:underline">{f.name ?? `Floor plan ${i + 1}`}</a></li>)}
              </ul>
            </section>
          )}
          <p className="text-[11px] text-slate-400">Project data from Reelly, refreshed daily. Check prices and availability with the developer before quoting.</p>
        </div>
      </div>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className="truncate text-sm font-semibold" title={value}>{value}</p>
    </div>
  );
}

function range(a: number | null, b: number | null, f: (n: number) => string) {
  if (a == null && b == null) return "—";
  if (a == null || b == null || Math.round(a) === Math.round(b)) return f((a ?? b)!);
  return `${f(a)} – ${f(b)}`;
}
