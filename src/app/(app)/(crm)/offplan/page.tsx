import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { canManage, requireUser } from "@/server/auth";
import { areaName, bedsLabel, getReellyKey, handoverLabel, handoverYear, ReellyError, reellyCatalogue, regionName, type ReellyProject } from "@/server/reelly";
import { PageHeader } from "@/components/ui";
import { Icon } from "@/components/icons";
import type { MapPin } from "./offplan-map";
import { OffplanExplorer } from "./offplan-explorer";

export const metadata: Metadata = { title: "Off-plan" };

const USD = 3.6725; // AED is pegged to the dollar
const SQM = 10.7639;
const SORTS = { updated: "Recently updated", price_asc: "Price: low to high", price_desc: "Price: high to low", handover: "Handover: soonest" } as const;

type SP = Record<string, string | string[] | undefined>;
const str = (sp: SP, k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim().slice(0, 80) : "");
const num = (sp: SP, k: string) => {
  const v = Number(str(sp, k).replace(/[,\s]/g, ""));
  return Number.isFinite(v) && v > 0 ? v : null;
};

export default async function OffplanPage({ searchParams }: PageProps<"/offplan">) {
  const session = await requireUser();
  const sp = (await searchParams) as SP;
  const conn = await getReellyKey(session.org.id);

  if (!conn) {
    return (
      <>
        <PageHeader title="Off-plan" subtitle="Every UAE off-plan launch with prices, payment plans and handover dates." />
        <div className="card grid place-items-center gap-3 p-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-mint-soft text-brand-dark"><Icon name="globe" className="h-6 w-6" /></span>
          <p className="font-display text-lg font-bold">Connect Reelly to see the off-plan market</p>
          <p className="max-w-md text-sm text-slate-500">Paste your company&apos;s Reelly API key once. Your team then searches every launch, matches projects to leads and adds them to your inventory.</p>
          {canManage(session.user.role) ? <Link href="/integrations/reelly" className="btn-primary">Connect Reelly</Link> : <p className="text-xs text-slate-500">Ask an owner or manager to connect it in Integrations.</p>}
        </div>
      </>
    );
  }

  let all: ReellyProject[];
  try {
    all = await reellyCatalogue(conn.key);
  } catch (e) {
    return (
      <>
        <PageHeader title="Off-plan" />
        <p className="rounded-lg border border-coral/40 bg-coral-soft px-4 py-3 text-sm text-coral-dark">
          {e instanceof ReellyError ? e.message : "Could not reach Reelly right now."}{" "}
          <Link href="/integrations/reelly" className="font-semibold underline">Check the connection</Link>
        </p>
      </>
    );
  }

  const f = {
    q: str(sp, "q").toLowerCase(),
    region: str(sp, "region"),
    developer: str(sp, "developer"),
    status: str(sp, "status"),
    sale: str(sp, "sale"),
    type: str(sp, "type"),
    beds: str(sp, "beds"),
    minPrice: num(sp, "min"),
    maxPrice: num(sp, "max"),
    handover: num(sp, "handover"),
    sort: (str(sp, "sort") in SORTS ? str(sp, "sort") : "updated") as keyof typeof SORTS,
  };
  const currency = str(sp, "cur") === "USD" ? "USD" : "AED";
  const unit = str(sp, "unit") === "m2" ? "m2" : "sqft";

  const options = {
    region: uniq(all.map(regionName)),
    developer: uniq(all.map((p) => p.developer ?? "")),
    status: uniqPairs(all.map((p) => [p.construction_status, p.construction_status_display])),
    sale: uniqPairs(all.map((p) => [p.sale_status, p.sale_status_display])),
    type: uniqPairs(all.flatMap((p) => (p.available_unit_types ?? []).map((t, i) => [t, p.available_unit_types_display?.[i] ?? t] as [string, string]))),
    handover: uniq(all.map((p) => String(handoverYear(p) ?? ""))).sort(),
  };

  const beds = f.beds === "" ? null : Number(f.beds);
  const rows = all
    .filter((p) => {
      if (f.q && ![p.name, p.developer, p.location?.district, p.location?.sector, p.location?.region].some((v) => v?.toLowerCase().includes(f.q))) return false;
      if (f.region && regionName(p) !== f.region) return false;
      if (f.developer && p.developer !== f.developer) return false;
      if (f.status && p.construction_status !== f.status) return false;
      if (f.sale && p.sale_status !== f.sale) return false;
      if (f.type && !(p.available_unit_types ?? []).includes(f.type)) return false;
      if (beds != null) {
        const lo = p.min_bedrooms ?? 0, hi = p.max_bedrooms ?? lo;
        if (beds === 5 ? hi < 5 : beds < lo || beds > hi) return false;
      }
      if (f.maxPrice && (p.min_price || Infinity) > f.maxPrice) return false;
      if (f.minPrice && (p.max_price || 0) < f.minPrice) return false;
      if (f.handover) {
        const y = handoverYear(p);
        if (!y || y > f.handover) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (f.sort === "price_asc") return (a.min_price || Infinity) - (b.min_price || Infinity) || 0;
      if (f.sort === "price_desc") return (b.min_price || 0) - (a.min_price || 0);
      if (f.sort === "handover") return (handoverYear(a) ?? 9999) - (handoverYear(b) ?? 9999);
      return (b.updated_at ?? "").localeCompare(a.updated_at ?? "");
    });

  // Price-per-sqft bands across the filtered set, for the map colours.
  const ppsf = (p: ReellyProject) => (p.min_price && p.min_size ? p.min_price / p.min_size : null);
  const sorted = rows.map(ppsf).filter((v): v is number => v != null).sort((a, b) => a - b);
  const t1 = sorted[Math.floor(sorted.length / 3)] ?? 0, t2 = sorted[Math.floor((sorted.length * 2) / 3)] ?? 0;
  const pins: MapPin[] = rows.map((p) => {
    const v = ppsf(p);
    return {
      id: p.id,
      name: p.name,
      lat: p.location?.latitude ?? NaN,
      lng: p.location?.longitude ?? NaN,
      band: v == null ? null : v < t1 ? 0 : v < t2 ? 1 : 2,
      label: p.min_price ? `from ${money(p.min_price, currency)}` : undefined,
      sub: `${areaName(p)}${p.developer ? ` · by ${p.developer}` : ""}`,
      image: p.cover_image?.url ?? null,
    };
  });

  const active = Object.entries(f).filter(([k, v]) => k !== "sort" && v !== "" && v != null).length;
  const current = Object.fromEntries(Object.entries(sp).filter(([, v]) => typeof v === "string" && v)) as Record<string, string>;
  const keep = (extra: Record<string, string>): Record<string, string> => ({ ...current, ...extra });
  const showMap = str(sp, "view") !== "list";

  return (
    <>
      <PageHeader
        title="Off-plan"
        subtitle={`${all.length.toLocaleString()} projects from Reelly · refreshed daily${conn.own ? "" : " · demo key"}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Toggle a={{ label: "AED", href: { query: keep({ cur: "AED" }) }, on: currency === "AED" }} b={{ label: "USD", href: { query: keep({ cur: "USD" }) }, on: currency === "USD" }} />
            <Toggle a={{ label: "ft²", href: { query: keep({ unit: "sqft" }) }, on: unit === "sqft" }} b={{ label: "m²", href: { query: keep({ unit: "m2" }) }, on: unit === "m2" }} />
            <Toggle a={{ label: "Map", href: { query: keep({ view: "map" }) }, on: showMap }} b={{ label: "List", href: { query: keep({ view: "list" }) }, on: !showMap }} />
          </div>
        }
      />

      <Form action="/offplan" data-nav scroll={false} className="card mb-4 grid gap-2 p-3 sm:grid-cols-3 lg:grid-cols-6">
        {currency === "USD" && <input type="hidden" name="cur" value="USD" />}
        {unit === "m2" && <input type="hidden" name="unit" value="m2" />}
        {!showMap && <input type="hidden" name="view" value="list" />}
        <input name="q" defaultValue={str(sp, "q")} placeholder="Project, developer or area" className="input h-9 py-1 sm:col-span-2" />
        <Select name="region" value={f.region} label="All regions" options={options.region.map((r) => [r, r])} />
        <Select name="developer" value={f.developer} label="All developers" options={options.developer.map((r) => [r, r])} />
        <Select name="type" value={f.type} label="Any type" options={options.type} />
        <Select name="beds" value={f.beds} label="Any beds" options={[["0", "Studio"], ["1", "1 bed"], ["2", "2 beds"], ["3", "3 beds"], ["4", "4 beds"], ["5", "5+ beds"]]} />
        <Select name="sale" value={f.sale} label="Any sale status" options={options.sale} />
        <Select name="status" value={f.status} label="Any construction" options={options.status} />
        <Select name="handover" value={f.handover ? String(f.handover) : ""} label="Any handover" options={options.handover.map((y) => [y, `By ${y}`])} />
        <input name="min" defaultValue={str(sp, "min")} inputMode="numeric" placeholder="Min price (AED)" className="input h-9 py-1" />
        <input name="max" defaultValue={str(sp, "max")} inputMode="numeric" placeholder="Max price (AED)" className="input h-9 py-1" />
        <Select name="sort" value={f.sort} options={Object.entries(SORTS)} />
        <div className="flex items-center gap-2 sm:col-span-3 lg:col-span-6">
          <button className="btn-primary h-9">Apply filters</button>
          {active > 0 && <Link href="/offplan" className="text-xs text-slate-500 underline hover:text-ink">Reset all ({active})</Link>}
          <span className="ml-auto text-sm font-semibold text-brand">{rows.length.toLocaleString()} projects</span>
        </div>
      </Form>

      {rows.length === 0 ? (
        <div className="card p-10 text-center text-sm text-slate-500">No projects match. Try fewer filters.</div>
      ) : (
        showMap ? (
          <OffplanExplorer pins={pins} cards={rows.slice(0, 2000).map((p) => ({ id: p.id, node: <ProjectCard p={p} currency={currency} unit={unit} /> }))} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rows.slice(0, 120).map((p) => (
              <ProjectCard key={p.id} p={p} currency={currency} unit={unit} />
            ))}
          </div>
        )
      )}
      {!showMap && rows.length > 120 && <p className="mt-4 text-center text-xs text-slate-500">Showing 120 of {rows.length}. Narrow the filters to see the rest.</p>}
    </>
  );
}

function ProjectCard({ p, currency, unit }: { p: ReellyProject; currency: string; unit: string }) {
  const size = p.min_size ? (unit === "m2" ? `${Math.round(p.min_size / SQM).toLocaleString()} m²` : `${Math.round(p.min_size).toLocaleString()} ft²`) : null;
  return (
    <Link href={`/offplan/${p.id}`} className="card group flex flex-col overflow-hidden transition hover:border-brand">
      <div className="relative aspect-[16/9] shrink-0 overflow-hidden bg-canvas">
        {p.cover_image?.url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.cover_image.url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        )}
        <div className="absolute left-2 top-2 flex gap-1">
          {p.sale_status_display && <span className="rounded-md bg-white/95 px-1.5 py-0.5 text-[11px] font-semibold text-ink">{p.sale_status_display}</span>}
          <span className="rounded-md bg-white/95 px-1.5 py-0.5 text-[11px] font-semibold text-ink">{handoverLabel(p)}</span>
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-bold group-hover:text-brand">{p.name}</h3>
        <p className="text-xs text-slate-500">{areaName(p)}{p.developer ? ` · by ${p.developer}` : ""}</p>
        <div className="mt-3 flex items-end justify-between gap-2">
          <div>
            <p className="text-[11px] text-slate-500">Price from</p>
            <p className="whitespace-nowrap font-display font-bold">{p.min_price ? money(p.min_price, currency) : "On request"}</p>
          </div>
          <p className="text-right text-xs text-slate-500">
            {[bedsLabel(p.min_bedrooms, p.max_bedrooms), size, (p.available_unit_types_display ?? []).slice(0, 2).join(", ")].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
    </Link>
  );
}

function money(aed: number, currency: string) {
  const v = currency === "USD" ? aed / USD : aed;
  if (v >= 1_000_000) return `${currency} ${(v / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (v >= 1_000) return `${currency} ${Math.round(v / 1_000)}K`;
  return `${currency} ${Math.round(v)}`;
}

function uniq(xs: string[]) {
  return [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
function uniqPairs(xs: (readonly [string | null, string | null])[]) {
  const m = new Map<string, string>();
  for (const [v, l] of xs) if (v) m.set(v, l ?? v);
  return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
}

function Select({ name, value, label, options }: { name: string; value: string; label?: string; options: (readonly [string, string])[] }) {
  return (
    <select name={name} defaultValue={value} className="input h-9 py-1">
      {label && <option value="">{label}</option>}
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

type T = { label: string; href: { query: Record<string, string> }; on: boolean };
function Toggle({ a, b }: { a: T; b: T }) {
  return (
    <nav className="flex rounded-lg border border-line bg-white p-0.5 text-xs">
      {[a, b].map((t) => (
        <Link key={t.label} href={t.href} className={`rounded-md px-2.5 py-1 font-medium ${t.on ? "bg-ink text-white" : "text-slate-600 hover:bg-canvas"}`}>{t.label}</Link>
      ))}
    </nav>
  );
}
