import "server-only";
import { and, asc, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { dfs, SeoError, budget } from "./dataforseo";

/**
 * Rank tracking: each tracked keyword is looked up on Google (top 100, the project's market)
 * once a week. Runs while people use SEO and from /api/cron/seo, a few keywords at a time.
 */

const WEEK = 7 * 86_400_000;
const PER_RUN = 10;
export const RANK_CHECK_USD = 0.02;

/** Where `domain` sits in Google's results for `keyword`. */
export async function checkPosition(who: { orgId: string; userId?: string | null }, keyword: string, domain: string, m: { locationCode: number; languageCode: string }) {
  const r = await dfs<{ items?: { type?: string; rank_group?: number; domain?: string; url?: string }[] }>(
    who,
    "/v3/serp/google/organic/live/regular",
    { keyword, location_code: m.locationCode, language_code: m.languageCode, depth: 100 },
    RANK_CHECK_USD,
  );
  const mine = (h?: string) => {
    const d = (h ?? "").replace(/^www\./, "");
    return d === domain || d.endsWith(`.${domain}`);
  };
  const hit = (r.items as { type?: string; rank_group?: number; domain?: string; url?: string }[]).find((it) => it.type === "organic" && mine(it.domain));
  return { position: hit?.rank_group ?? null, url: hit?.url ?? null };
}

export async function recordCheck(k: schema.SeoKeyword, found: { position: number | null; url: string | null }) {
  const best = found.position == null ? k.bestPosition : Math.min(found.position, k.bestPosition ?? 999);
  await db
    .update(schema.seoKeywords)
    .set({ position: found.position, previousPosition: k.checkedAt ? k.position : null, bestPosition: best, url: found.url, checkedAt: new Date() })
    .where(eq(schema.seoKeywords.id, k.id));
  await db.insert(schema.seoRankChecks).values({ orgId: k.orgId, keywordId: k.id, position: found.position, url: found.url });
}

const g = globalThis as unknown as { __seoRuns?: Map<string, number> };
const lastRun = (g.__seoRuns ??= new Map());

/** Check keywords that are due (new, or a week old). At most once every 10 minutes per company. */
export async function runRankChecks(orgId: string, opts: { force?: boolean } = {}) {
  if (!opts.force && Date.now() - (lastRun.get(orgId) ?? 0) < 600_000) return { skipped: true as const };
  lastRun.set(orgId, Date.now());
  const due = await db
    .select({ k: schema.seoKeywords, p: schema.seoProjects })
    .from(schema.seoKeywords)
    .innerJoin(schema.seoProjects, eq(schema.seoProjects.id, schema.seoKeywords.projectId))
    .where(and(eq(schema.seoKeywords.orgId, orgId), or(isNull(schema.seoKeywords.checkedAt), lt(schema.seoKeywords.checkedAt, new Date(Date.now() - WEEK)))))
    .orderBy(sql`${schema.seoKeywords.checkedAt} asc nulls first`, asc(schema.seoKeywords.createdAt))
    .limit(PER_RUN);
  if (!due.length) return { checked: 0 };
  // Leave the allowance for people's own searches once it's nearly gone.
  if ((await budget(orgId)).left < RANK_CHECK_USD * due.length + 0.5) return { checked: 0, reason: "allowance" };
  let checked = 0;
  for (const { k, p } of due) {
    try {
      await recordCheck(k, await checkPosition({ orgId }, k.keyword, p.domain, p));
      checked++;
    } catch (e) {
      if (e instanceof SeoError) break;
      console.error("seo rank check", e);
    }
  }
  return { checked };
}

/** Every company with tracked keywords (for /api/cron/seo). */
export async function runRankChecksForAll() {
  const orgs = await db.selectDistinct({ id: schema.seoKeywords.orgId }).from(schema.seoKeywords);
  const out: Record<string, unknown> = {};
  for (const { id } of orgs) out[id] = await runRankChecks(id, { force: true }).catch((e) => ({ error: String(e) }));
  return out;
}
