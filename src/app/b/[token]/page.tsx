import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { getCurrentUser } from "@/server/auth";
import { brochureByCode, isPreviewBot, readBrochure, recordBrochureView, USD_PEG, type Brochure } from "@/server/brochure";
import {
  areaName,
  bedsLabel,
  getReellyKey,
  handoverLabel,
  paymentPlanSummary,
  paymentSplit,
  projectGallery,
  reellyProject,
  regionName,
  type ReellyProjectDetail,
} from "@/server/reelly";
import { formatMoney } from "@/lib/labels";
import { OffplanMap } from "@/app/(app)/(crm)/offplan/offplan-map";
import { PrintButton } from "./print-button";

/**
 * The client-facing brochure. No login: a short code from the brochures table (tracked), or a
 * signed token (the builder's live preview, never tracked). It stops working if the agent is
 * deactivated or the company loses access.
 */
async function load(param: string) {
  const saved = param.includes(".") ? null : await brochureByCode(param);
  const b = saved?.b ?? (param.includes(".") ? readBrochure(param) : null);
  if (!b) return null;
  const [row] = await db
    .select({ user: schema.users, org: schema.organizations })
    .from(schema.users)
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.users.orgId))
    .where(and(eq(schema.users.id, b.u), eq(schema.users.orgId, b.o), eq(schema.users.isActive, true)))
    .limit(1);
  if (!row || row.org.status !== "active") return null;
  const conn = await getReellyKey(b.o);
  if (!conn) return null;
  try {
    const p = await reellyProject(conn.key, b.p);
    return { b, p, user: row.user, org: row.org, saved: saved?.row ?? null };
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps<"/b/[token]">): Promise<Metadata> {
  const data = await load((await params).token);
  if (!data) return { title: "Brochure", robots: { index: false } };
  const { b, p } = data;
  const title = b.t || `${p.name} · ${areaName(p)}`;
  const description = [p.min_price ? `From ${money(p.min_price, b.c)}` : null, bedsLabel(p.min_bedrooms, p.max_bedrooms), `Handover ${handoverLabel(p)}`, `Shared by ${b.n}`]
    .filter(Boolean)
    .join(" · ");
  const image = projectGallery(p)[b.i ?? 0];
  return {
    title: { absolute: title },
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, images: image ? [image] : undefined, type: "website" },
  };
}

function money(v: number, c: Brochure["c"]) {
  return c === "USD" ? formatMoney(Math.round(v / USD_PEG), "USD") : formatMoney(v, "AED");
}

function range(a: number | null, b: number | null, f: (n: number) => string) {
  if (a == null && b == null) return "—";
  if (a == null || b == null || Math.round(a) === Math.round(b)) return f((a ?? b)!);
  return `${f(a)} – ${f(b)}`;
}

export default async function BrochurePage({ params, searchParams }: PageProps<"/b/[token]">) {
  const data = await load((await params).token);
  if (!data) notFound();
  const { b, p, user, org, saved } = data;
  const sp = await searchParams;
  const preview = sp.preview === "1";

  // Count real client opens: not link-preview bots, not the agent's own company checking it.
  if (saved && !preview) {
    const ua = (await headers()).get("user-agent") ?? "";
    const viewer = await getCurrentUser();
    if (!isPreviewBot(ua) && viewer?.org.id !== saved.orgId) after(() => recordBrochureView(saved, ua));
  }
  const show = (k: string) => b.s.includes(k);

  const photos = projectGallery(p, 7);
  const cover = photos[b.i ?? 0] ?? photos[0];
  const rest = photos.filter((u) => u !== cover).slice(0, 6);
  const area = areaName(p);
  const plan = p.payment_plans?.[0];
  const digits = b.ph?.replace(/\D/g, "");
  const waText = encodeURIComponent(`Hi ${b.n.split(" ")[0]}, I saw the brochure for ${p.name} and would like to know more.`);
  const sqft = (n: number) => `${Math.round(n).toLocaleString()} ft²`;

  const facts: [string, string][] = [
    ["Starting price", p.min_price ? money(p.min_price, b.c) : "On request"],
    ["Bedrooms", bedsLabel(p.min_bedrooms, p.max_bedrooms) ?? "—"],
    ["Sizes", p.min_size ? range(p.min_size, p.max_size, sqft) : "—"],
    ["Handover", handoverLabel(p)],
    ["Property type", (p.available_unit_types_display ?? []).join(", ") || "—"],
    ["Construction", p.readiness_progress != null ? `${Math.round(p.readiness_progress)}% built` : (p.construction_status_display ?? "—")],
    ...(p.furnishing_display ? [["Furnishing", p.furnishing_display] as [string, string]] : []),
    ...(p.service_charge ? [["Service charge", p.service_charge] as [string, string]] : []),
  ];

  return (
    <div className="min-h-screen bg-canvas print:bg-white">
      <style>{`@page { size: A4; margin: 10mm; } @media print { * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>
      <div className="mx-auto max-w-4xl px-4 pb-28 pt-6 sm:px-6 print:max-w-none print:p-0">
        <header className="mb-4 flex items-center justify-between gap-4 text-sm">
          <p className="font-semibold text-ink">{org.name}</p>
          <div className="flex items-center gap-3">
            {b.f && <p className="text-slate-500">Prepared for <span className="font-medium text-ink">{b.f}</span></p>}
            {!preview && <PrintButton auto={sp.print === "1"} />}
          </div>
        </header>

        <section className="relative overflow-hidden rounded-2xl bg-ink text-white">
          {cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt={p.name} className="h-[380px] w-full object-cover opacity-90 sm:h-[440px] print:h-[300px]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
            <div className="mb-3 flex flex-wrap gap-2 text-xs font-semibold">
              {p.sale_status_display && <span className="rounded-full bg-white/90 px-2.5 py-1 text-ink">{p.sale_status_display}</span>}
              <span className="rounded-full bg-white/20 px-2.5 py-1 backdrop-blur">Handover {handoverLabel(p)}</span>
            </div>
            <h1 className="font-display text-3xl font-bold sm:text-5xl">{b.t || p.name}</h1>
            <p className="mt-2 text-sm text-white/80 sm:text-base">
              {b.t ? `${p.name} · ` : ""}{area}, {regionName(p)}{p.developer ? ` · by ${p.developer}` : ""}
            </p>
            {p.min_price ? <p className="mt-4 text-lg">From <span className="text-2xl font-bold sm:text-3xl">{money(p.min_price, b.c)}</span></p> : null}
          </div>
        </section>

        {b.m && (
          <section className="mt-6 rounded-2xl border border-line bg-white p-6 break-inside-avoid">
            <p className="whitespace-pre-line text-[15px] leading-relaxed text-slate-700">{b.m}</p>
            <p className="mt-3 text-sm font-semibold">— {b.n}</p>
          </section>
        )}

        {show("k") && (
          <section className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4 break-inside-avoid">
            {facts.map(([k, v]) => (
              <div key={k} className="bg-white p-4">
                <p className="text-[11px] uppercase tracking-wide text-slate-500">{k}</p>
                <p className="mt-1 text-sm font-semibold">{v}</p>
              </div>
            ))}
          </section>
        )}

        {show("g") && rest.length > 0 && (
          <section className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 break-inside-avoid">
            {rest.map((src) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={src} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-xl bg-line object-cover" />
            ))}
          </section>
        )}

        {show("p") && plan && (
          <Block title="Payment plan" aside={paymentSplit(plan) ?? undefined}>
            <div className="grid gap-3 sm:grid-cols-3">
              {plan.steps
                .filter((s) => s.percentage)
                .slice(0, 6)
                .map((s, i) => (
                  <div key={i} className="rounded-xl bg-canvas p-4">
                    <p className="font-display text-3xl font-bold text-brand">{Math.round(Number(s.percentage))}%</p>
                    <p className="mt-1 text-sm text-slate-600">{paymentPlanSummary({ ...plan, steps: [s] })[0]?.replace(/^\d+%\s*/, "") ?? s.name}</p>
                  </div>
                ))}
            </div>
            {(p.payment_plans?.length ?? 0) > 1 && <p className="mt-3 text-xs text-slate-500">Other payment plans are available. Ask me for details.</p>}
          </Block>
        )}

        {show("u") && (p.typical_units?.length ?? 0) > 0 && (
          <Block title="Unit types and prices">
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wide text-slate-400">
                <tr><th className="pb-2 font-medium">Type</th><th className="pb-2 font-medium">Size</th><th className="pb-2 text-right font-medium">Price</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {summariseUnits(p).map((u) => (
                  <tr key={u.label}>
                    <td className="py-2 font-medium">{u.label}</td>
                    <td className="py-2 tabular-nums text-slate-600">{range(u.minSize, u.maxSize, sqft)}</td>
                    <td className="py-2 text-right tabular-nums">{range(u.minPrice, u.maxPrice, (n) => money(n, b.c))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Block>
        )}

        {show("l") && p.location?.latitude && p.location?.longitude && (
          <Block title="Location">
            <div className="grid gap-4 sm:grid-cols-2">
              <OffplanMap single height="aspect-[4/3]" pins={[{ id: p.id, name: p.name, lat: p.location.latitude, lng: p.location.longitude, band: null }]} />
              {(p.project_map_points?.length ?? 0) > 0 && (
                <ul className="space-y-2 text-sm">
                  {p.project_map_points!.slice(0, 8).map((m, i) => (
                    <li key={i} className="flex justify-between gap-3 border-b border-line pb-2">
                      <span className="text-slate-700">{m.map_point_name}</span>
                      <span className="shrink-0 tabular-nums text-slate-500">{m.time != null ? `${Math.round(m.time)} min` : m.distance != null ? `${m.distance} km` : ""}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Block>
        )}

        {show("a") && (p.overview || p.short_description) && (
          <Block title="About the project">
            <div className="space-y-2 text-sm leading-relaxed text-slate-700">
              {(p.overview ?? p.short_description ?? "")
                .split(/\n+/)
                .filter((x) => x.trim())
                .slice(0, 14)
                .map((line, i) =>
                  /^#+\s/.test(line) ? <p key={i} className="pt-2 font-semibold text-ink">{line.replace(/^#+\s*/, "")}</p> : <p key={i}>{line.replace(/^[-*]\s*/, "• ")}</p>,
                )}
            </div>
          </Block>
        )}

        <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-ink p-6 text-white break-inside-avoid">
          <div>
            <p className="text-xs uppercase tracking-wide text-white/50">Your advisor</p>
            <p className="mt-1 text-xl font-bold">{b.n}</p>
            <p className="text-sm text-white/70">{org.name}{user.brokerCardNo ? ` · BRN ${user.brokerCardNo}` : ""}</p>
            <p className="mt-2 text-sm text-white/80">{[b.ph, b.e].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            {digits && <a href={`https://wa.me/${digits}?text=${waText}`} target="_blank" rel="noreferrer" className="btn h-10 bg-[#25D366] px-4 font-semibold text-white">WhatsApp me</a>}
            {b.ph && <a href={`tel:${b.ph.replace(/[^\d+]/g, "")}`} className="btn h-10 bg-white px-4 font-semibold text-ink">Call</a>}
            {b.e && <a href={`mailto:${b.e}?subject=${encodeURIComponent(p.name)}`} className="btn h-10 border border-white/30 px-4 text-white">Email</a>}
          </div>
        </section>

        <p className="mt-6 text-center text-[11px] leading-relaxed text-slate-400">
          Prices, availability and payment plans are indicative and set by the developer; they may change without notice. Please confirm before any commitment.
        </p>
      </div>

      {digits && !preview && (
        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-white/95 p-3 backdrop-blur sm:hidden print:hidden">
          <a href={`https://wa.me/${digits}?text=${waText}`} target="_blank" rel="noreferrer" className="btn h-11 w-full bg-[#25D366] font-semibold text-white">WhatsApp {b.n.split(" ")[0]}</a>
        </div>
      )}
    </div>
  );
}

function Block({ title, aside, children }: { title: string; aside?: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 rounded-2xl border border-line bg-white p-6 break-inside-avoid">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold">{title}</h2>
        {aside && <span className="rounded-full bg-sand px-2.5 py-0.5 text-xs font-semibold tabular-nums">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** Collapses Reelly's many rows into one line per bedroom type, so the table fits a page. */
function summariseUnits(p: ReellyProjectDetail) {
  const groups = new Map<string, { label: string; order: number; minSize: number | null; maxSize: number | null; minPrice: number | null; maxPrice: number | null }>();
  const lo = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.min(a, b));
  const hi = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.max(a, b));
  for (const u of p.typical_units ?? []) {
    const label = u.bedrooms === 0 ? "Studio" : u.bedrooms == null ? "Other" : `${u.bedrooms} bedroom`;
    const g = groups.get(label) ?? { label, order: u.bedrooms ?? 99, minSize: null, maxSize: null, minPrice: null, maxPrice: null };
    g.minSize = lo(g.minSize, u.from_size_sqft);
    g.maxSize = hi(g.maxSize, u.to_size_sqft ?? u.from_size_sqft);
    g.minPrice = lo(g.minPrice, u.from_price_aed || null);
    g.maxPrice = hi(g.maxPrice, u.to_price_aed || u.from_price_aed || null);
    groups.set(label, g);
  }
  return [...groups.values()].sort((a, b) => a.order - b.order);
}
