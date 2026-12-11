import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema } from "./db";
import { decryptSecret } from "./ai/crypto";

/**
 * Reelly off-plan catalogue (read-only API, docs.reelly.ai).
 * Each company connects its own Reelly key, so the data stays under that company's own
 * Reelly licence. REELLY_API_KEY is only a fallback for local development and demos.
 */
const BASE = "https://api-reelly.up.railway.app/api/v2/clients";
const HOUR = 3600;

export type ReellyMedia = { url: string; metadata?: { width?: number; height?: number } | null } | null;
export type ReellyLocation = {
  region: string | null;
  district: string | null;
  sector: string | null;
  latitude: number | null;
  longitude: number | null;
} | null;

export type ReellyProject = {
  id: number;
  slug_name: string;
  name: string;
  developer: string | null;
  construction_status: string | null;
  construction_status_display: string | null;
  sale_status: string | null;
  sale_status_display: string | null;
  overview: string | null;
  short_description: string | null;
  completion_date: string | null;
  completion_datetime: string | null;
  construction_end_date: string | null;
  units_count: number | null;
  location: ReellyLocation;
  min_price: number | null;
  max_price: number | null;
  min_size: number | null;
  max_size: number | null;
  min_bedrooms: number | null;
  max_bedrooms: number | null;
  available_unit_types: string[] | null;
  available_unit_types_display: string[] | null;
  price_currency: string | null;
  area_unit: string | null;
  cover_image: ReellyMedia;
  updated_at: string | null;
  post_handover?: boolean;
};

export type ReellyPaymentStep = { name: string; percentage: number | null; fixed_amount: number | null; stage_type: string | null; children?: ReellyPaymentStep[] };
export type ReellyProjectDetail = ReellyProject & {
  project_amenities: { name?: string; icon?: ReellyMedia; amenity?: { name?: string; icon?: ReellyMedia } }[] | null;
  construction_start_date: string | null;
  building_count: number | null;
  project_map_points: { map_point_name: string; distance: number | null; time: number | null }[] | null;
  readiness_progress: number | null;
  service_charge: string | null;
  furnishing_display: string | null;
  escrow_number: string | null;
  typical_units: {
    bedrooms: number | null;
    from_price_aed: number | null;
    to_price_aed: number | null;
    from_size_sqft: number | null;
    to_size_sqft: number | null;
    unit_type?: string | null;
    layout?: { image: ReellyMedia }[] | null;
  }[] | null;
  floor_plans: { name: string | null; file: string }[] | null;
  marketing_brochure: string | null;
  payment_plans: { id: number; name: string | null; months_after_handover: number | null; eoi: string | null; steps: ReellyPaymentStep[] }[] | null;
  general_plan: ReellyMedia;
  lobby: { url: string }[] | null;
  interior: { url: string }[] | null;
  architecture: { url: string }[] | null;
};

export class ReellyError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/** The company's own Reelly key, or the dev fallback. Null means "not connected". */
export async function getReellyKey(orgId: string): Promise<{ key: string; own: boolean } | null> {
  const [row] = await db
    .select({ encrypted: schema.portalCredentials.encrypted })
    .from(schema.portalCredentials)
    .where(and(eq(schema.portalCredentials.orgId, orgId), eq(schema.portalCredentials.portal, "reelly")))
    .limit(1);
  if (row) {
    try {
      const { apiKey } = JSON.parse(decryptSecret(row.encrypted)) as { apiKey: string };
      if (apiKey) return { key: apiKey, own: true };
    } catch {
      /* fall through */
    }
  }
  const env = process.env.REELLY_API_KEY;
  return env ? { key: env, own: false } : null;
}

async function call<T>(key: string, path: string, revalidate = HOUR): Promise<T> {
  const url = path.startsWith("http") ? path : `${BASE}${path}`;
  const res = await fetch(url, { headers: { "X-API-Key": key, Accept: "application/json" }, next: { revalidate } });
  if (!res.ok) {
    const msg =
      res.status === 401 || res.status === 403
        ? "Reelly did not accept this API key, or your Reelly plan does not include this data."
        : res.status === 429
          ? "Reelly is rate-limiting requests. Try again in a minute."
          : `Reelly returned an error (${res.status}).`;
    throw new ReellyError(msg, res.status);
  }
  return (await res.json()) as T;
}

type Page<T> = { count: number; next: string | null; results: T[] };

// Also kept in memory for a few minutes, so filtering doesn't re-read every cached page.
const CATALOGUE_TTL = 5 * 60_000;
const catalogues = new Map<string, { at: number; projects: ReellyProject[] }>();

/** Every published project the key can see, cached for an hour. */
export async function reellyCatalogue(key: string): Promise<ReellyProject[]> {
  const hit = catalogues.get(key);
  if (hit && Date.now() - hit.at < CATALOGUE_TTL) return hit.projects;
  const page = (offset: number) => call<Page<ReellyProject>>(key, `/projects?limit=100&offset=${offset}&preferred_currency=AED`);
  const first = await page(0);
  const size = first.results.length;
  const offsets: number[] = [];
  if (first.next && size) for (let o = size; o < first.count && offsets.length < 39; o += size) offsets.push(o);
  // Four at a time: one by one took most of a minute the first time, all at once trips Reelly's rate limit.
  const projects = [...first.results];
  for (let i = 0; i < offsets.length; i += 4) {
    for (const p of await Promise.all(offsets.slice(i, i + 4).map(page))) projects.push(...p.results);
  }
  catalogues.set(key, { at: Date.now(), projects });
  return projects;
}

export async function reellyProject(key: string, id: number) {
  return call<ReellyProjectDetail>(key, `/projects/${id}?preferred_currency=AED`);
}

export type ReellyDeveloper = { name: string; website: string | null; description: string | null; logo: string | null };

/**
 * A developer's logo and profile, matched by name. Reelly only offers the whole list (too big
 * to cache as is), so just this developer's entry is kept, for a day.
 */
export async function reellyDeveloper(key: string, name: string | null): Promise<ReellyDeveloper | null> {
  const want = name?.trim().toLowerCase();
  if (!want) return null;
  const get = unstable_cache(
    async () => {
      const res = await fetch(`${BASE}/developers`, { headers: { "X-API-Key": key, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`Reelly developers: ${res.status}`);
      const all = (await res.json()) as { name: string; website: string | null; description: string | null; logo: ReellyMedia }[];
      const d = all.find((x) => x.name?.trim().toLowerCase() === want);
      return d ? { name: d.name.trim(), website: d.website, description: d.description, logo: d.logo?.url ?? null } : null;
    },
    ["reelly-developer", createHash("sha256").update(key).digest("base64url").slice(0, 16), want],
    { revalidate: 24 * HOUR },
  );
  return get().catch(() => null);
}

/** Cheap check used when a company saves its key. */
export async function testReellyKey(key: string) {
  const page = await call<Page<ReellyProject>>(key, `/projects?limit=1`, 0);
  return page.count;
}

/* ---------- helpers shared by pages and the assistant ---------- */

/** "Dubai Emirate" and "Dubai" are the same place. */
export function regionName(p: Pick<ReellyProject, "location">) {
  return (p.location?.region ?? "").replace(/\s*Emirate$/i, "").trim() || "UAE";
}

export function areaName(p: Pick<ReellyProject, "location">) {
  return p.location?.district || p.location?.sector || regionName(p);
}

/** Handover year from "Q2 2026", an ISO date or the construction end date. */
export function handoverYear(p: Pick<ReellyProject, "completion_date" | "completion_datetime" | "construction_end_date">) {
  const s = p.completion_datetime ?? p.construction_end_date ?? p.completion_date ?? "";
  const m = s.match(/(20\d{2})/);
  return m ? Number(m[1]) : null;
}

export function handoverLabel(p: Pick<ReellyProject, "completion_date" | "completion_datetime" | "construction_end_date">) {
  if (p.completion_date) return p.completion_date;
  const y = handoverYear(p);
  return y ? String(y) : "TBA";
}

export function bedsLabel(min: number | null, max: number | null) {
  if (min == null && max == null) return null;
  const f = (n: number) => (n === 0 ? "Studio" : `${Math.round(n)}`);
  if (min == null || max == null || min === max) return `${f((min ?? max)!)}${(min ?? max) ? " bed" : ""}`;
  return `${f(min)}–${Math.round(max)} bed`;
}

/** One line per payment step, e.g. "20% On booking". */
export function paymentPlanSummary(plan: NonNullable<ReellyProjectDetail["payment_plans"]>[number]) {
  const flat: ReellyPaymentStep[] = [];
  const walk = (s: ReellyPaymentStep[]) => s.forEach((x) => (x.children?.length ? walk(x.children) : flat.push(x)));
  walk(plan.steps ?? []);
  return flat.map((s) => `${s.percentage != null ? `${Math.round(s.percentage * 10) / 10}%` : s.fixed_amount ? `AED ${s.fixed_amount.toLocaleString()}` : ""} ${s.name}`.trim());
}

/** Split such as "60/40" from booking/construction vs handover/post-handover. */
export function paymentSplit(plan: NonNullable<ReellyProjectDetail["payment_plans"]>[number]) {
  let before = 0;
  let after = 0;
  const walk = (s: ReellyPaymentStep[]) =>
    s.forEach((x) => {
      if (x.children?.length) return walk(x.children);
      const p = x.percentage ?? 0;
      if (/handover/i.test(x.stage_type ?? "") || /handover/i.test(x.name)) after += p;
      else before += p;
    });
  walk(plan.steps ?? []);
  if (!before && !after) return null;
  return `${Math.round(before)}/${Math.round(after)}`;
}

/** Up to `max` distinct photos: cover first, then architecture, interior, lobby. */
export function projectGallery(p: ReellyProjectDetail, max = 5) {
  const seen = new Set<string>();
  return [p.cover_image, ...(p.architecture ?? []), ...(p.interior ?? []), ...(p.lobby ?? [])]
    .map((m) => m?.url)
    .filter((u): u is string => !!u && !seen.has(u) && !!seen.add(u))
    .slice(0, max);
}
