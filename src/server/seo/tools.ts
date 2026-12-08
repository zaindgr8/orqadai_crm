import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { dfs } from "./dataforseo";

/**
 * The SEO tools, each turning DataForSEO's answer into a small, stable shape that is saved
 * as a report: opening it again later costs nothing.
 */

type Who = { orgId: string; userId?: string | null };
type Market = { locationCode: number; languageCode: string };

/* eslint-disable @typescript-eslint/no-explicit-any -- DataForSEO's JSON is untyped; each tool picks the fields it needs. */
type Any = any;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

// ---------- Saved reports ----------

export type ReportKind = "keywords" | "overview" | "competitors" | "gap" | "backlinks" | "audit" | "speed" | "ai";

export async function latestReport<T>(orgId: string, kind: ReportKind, input: string) {
  const [r] = await db
    .select()
    .from(schema.seoReports)
    .where(and(eq(schema.seoReports.orgId, orgId), eq(schema.seoReports.kind, kind), eq(schema.seoReports.input, input)))
    .orderBy(desc(schema.seoReports.createdAt))
    .limit(1);
  return r ? { ...r, data: r.data as T } : null;
}

export async function saveReport<T>(who: Who, projectId: string | null, kind: ReportKind, input: string, data: T, costUsd: number) {
  const [r] = await db
    .insert(schema.seoReports)
    .values({ orgId: who.orgId, projectId, kind, input, data, costUsd, createdById: who.userId ?? null })
    .returning({ id: schema.seoReports.id, createdAt: schema.seoReports.createdAt });
  return { ...r, data, costUsd };
}

/** Input key so the same search in the same market finds its saved report. */
export const reportKey = (m: Market, ...parts: string[]) => [...parts.map((p) => p.trim().toLowerCase()), m.locationCode, m.languageCode].join("|");

// ---------- Keyword research ----------

export type KeywordRow = {
  keyword: string;
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
  competition: string | null;
  intent: string | null;
  trend: number[];
};

function keywordRow(k: Any): KeywordRow | null {
  const d = k?.keyword_data ?? k;
  if (!d?.keyword) return null;
  const info = d.keyword_info ?? {};
  const months: Any[] = Array.isArray(info.monthly_searches) ? info.monthly_searches : [];
  return {
    keyword: String(d.keyword),
    volume: num(info.search_volume),
    difficulty: num(d.keyword_properties?.keyword_difficulty),
    cpc: num(info.cpc),
    competition: info.competition_level ?? null,
    intent: d.search_intent_info?.main_intent ?? null,
    trend: months
      .slice(0, 12)
      .reverse()
      .map((m) => num(m?.search_volume) ?? 0),
  };
}

export async function keywordResearch(who: Who, projectId: string | null, seed: string, m: Market) {
  const base = { keyword: seed, location_code: m.locationCode, language_code: m.languageCode };
  const first = await dfs<Any>(who, "/v3/dataforseo_labs/google/keyword_suggestions/live", { ...base, include_seed_keyword: true, limit: 100 }, 0.03);
  let cost = first.cost;
  const rows: KeywordRow[] = [];
  const seedRow = keywordRow(first.result?.seed_keyword_data ? { keyword_data: { keyword: seed, ...first.result.seed_keyword_data } } : null);
  if (seedRow) rows.push(seedRow);
  for (const it of first.items) {
    const r = keywordRow(it);
    if (r && r.keyword !== seedRow?.keyword) rows.push(r);
  }
  // Long or local phrases often have no "suggestions": related searches fill the gap.
  if (rows.length < 10) {
    const rel = await dfs<Any>(who, "/v3/dataforseo_labs/google/related_keywords/live", { ...base, depth: 2, limit: 100 }, 0.03);
    cost += rel.cost;
    const seen = new Set(rows.map((r) => r.keyword));
    for (const it of rel.items) {
      const r = keywordRow(it);
      if (r && !seen.has(r.keyword)) {
        seen.add(r.keyword);
        rows.push(r);
      }
    }
  }
  rows.sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1));
  return saveReport(who, projectId, "keywords", reportKey(m, seed), { seed, rows }, cost);
}

// ---------- A domain: overview, the keywords it ranks for ----------

export type RankedRow = { keyword: string; volume: number | null; position: number | null; url: string | null; traffic: number | null };
export type Overview = {
  domain: string;
  keywords: number | null;
  traffic: number | null;
  top3: number;
  top10: number;
  ranked: RankedRow[];
};

async function rankedKeywords(who: Who, domain: string, m: Market, limit: number) {
  const r = await dfs<Any>(
    who,
    "/v3/dataforseo_labs/google/ranked_keywords/live",
    { target: domain, location_code: m.locationCode, language_code: m.languageCode, limit, order_by: ["keyword_data.keyword_info.search_volume,desc"] },
    0.012 + limit * 0.00015,
  );
  const rows: RankedRow[] = r.items.map((it: Any) => ({
    keyword: String(it?.keyword_data?.keyword ?? ""),
    volume: num(it?.keyword_data?.keyword_info?.search_volume),
    position: num(it?.ranked_serp_element?.serp_item?.rank_absolute),
    url: it?.ranked_serp_element?.serp_item?.url ?? null,
    traffic: num(it?.ranked_serp_element?.serp_item?.etv),
  }));
  return { rows: rows.filter((x) => x.keyword), cost: r.cost, total: num(r.result?.total_count) };
}

export async function domainOverview(who: Who, projectId: string | null, domain: string, m: Market) {
  const [ov, ranked] = await Promise.all([
    dfs<Any>(who, "/v3/dataforseo_labs/google/domain_rank_overview/live", { target: domain, location_code: m.locationCode, language_code: m.languageCode }, 0.015),
    rankedKeywords(who, domain, m, 100),
  ]);
  const o = (ov.items[0] as Any)?.metrics?.organic ?? {};
  const data: Overview = {
    domain,
    keywords: num(o.count) ?? ranked.total,
    traffic: num(o.etv),
    top3: (num(o.pos_1) ?? 0) + (num(o.pos_2_3) ?? 0),
    top10: (num(o.pos_1) ?? 0) + (num(o.pos_2_3) ?? 0) + (num(o.pos_4_10) ?? 0),
    ranked: ranked.rows,
  };
  return saveReport(who, projectId, "overview", reportKey(m, domain), data, ov.cost + ranked.cost);
}

// ---------- Competitors and the keyword gap ----------

export type CompetitorRow = { domain: string; shared: number | null; avgPosition: number | null; keywords: number | null; traffic: number | null };

export async function competitors(who: Who, projectId: string | null, domain: string, m: Market) {
  const r = await dfs<Any>(
    who,
    "/v3/dataforseo_labs/google/competitors_domain/live",
    { target: domain, location_code: m.locationCode, language_code: m.languageCode, limit: 20, exclude_top_domains: true },
    0.02,
  );
  const rows: CompetitorRow[] = r.items
    .map((it: Any) => ({
      domain: String(it?.domain ?? ""),
      shared: num(it?.intersections),
      avgPosition: num(it?.avg_position),
      keywords: num(it?.full_domain_metrics?.organic?.count),
      traffic: num(it?.full_domain_metrics?.organic?.etv),
    }))
    .filter((x: CompetitorRow) => x.domain && x.domain !== domain);
  return saveReport(who, projectId, "competitors", reportKey(m, domain), { domain, rows }, r.cost);
}

export type GapRow = { keyword: string; volume: number | null; theirPosition: number | null; theirUrl: string | null; difficulty: number | null };

/** Keywords a competitor ranks for and you don't. */
export async function keywordGap(who: Who, projectId: string | null, domain: string, rival: string, m: Market) {
  const r = await dfs<Any>(
    who,
    "/v3/dataforseo_labs/google/domain_intersection/live",
    {
      target1: rival,
      target2: domain,
      intersections: false,
      location_code: m.locationCode,
      language_code: m.languageCode,
      limit: 100,
      order_by: ["keyword_data.keyword_info.search_volume,desc"],
    },
    0.03,
  );
  const rows: GapRow[] = r.items
    .map((it: Any) => ({
      keyword: String(it?.keyword_data?.keyword ?? ""),
      volume: num(it?.keyword_data?.keyword_info?.search_volume),
      difficulty: num(it?.keyword_data?.keyword_properties?.keyword_difficulty),
      theirPosition: num(it?.first_domain_serp_element?.rank_absolute),
      theirUrl: it?.first_domain_serp_element?.url ?? null,
    }))
    .filter((x: GapRow) => x.keyword);
  return saveReport(who, projectId, "gap", reportKey(m, domain, rival), { domain, rival, rows }, r.cost);
}

// ---------- Backlinks ----------

export type Backlinks = {
  domain: string;
  backlinks: number | null;
  referringDomains: number | null;
  rank: number | null;
  spamScore: number | null;
  nofollowDomains: number | null;
  brokenBacklinks: number | null;
  domains: { domain: string; rank: number | null; backlinks: number | null; firstSeen: string | null }[];
  links: { from: string; to: string; anchor: string | null; dofollow: boolean; rank: number | null; firstSeen: string | null }[];
};

export async function backlinks(who: Who, projectId: string | null, domain: string) {
  const target = { target: domain, include_subdomains: true };
  const [s, d, l] = await Promise.all([
    dfs<Any>(who, "/v3/backlinks/summary/live", { ...target, backlinks_status_type: "live" }, 0.03),
    dfs<Any>(who, "/v3/backlinks/referring_domains/live", { ...target, limit: 50, order_by: ["rank,desc"], backlinks_status_type: "live" }, 0.03),
    dfs<Any>(who, "/v3/backlinks/backlinks/live", { ...target, limit: 50, mode: "one_per_domain", order_by: ["rank,desc"], backlinks_status_type: "live" }, 0.03),
  ]);
  const r = s.result ?? {};
  const data: Backlinks = {
    domain,
    backlinks: num(r.backlinks),
    referringDomains: num(r.referring_domains),
    rank: num(r.rank),
    spamScore: num(r.backlinks_spam_score),
    nofollowDomains: num(r.referring_domains_nofollow),
    brokenBacklinks: num(r.broken_backlinks),
    domains: d.items.map((it: Any) => ({ domain: String(it?.domain ?? ""), rank: num(it?.rank), backlinks: num(it?.backlinks), firstSeen: it?.first_seen ?? null })),
    links: l.items.map((it: Any) => ({
      from: String(it?.url_from ?? ""),
      to: String(it?.url_to ?? ""),
      anchor: it?.anchor ?? null,
      dofollow: Boolean(it?.dofollow),
      rank: num(it?.rank),
      firstSeen: it?.first_seen ?? null,
    })),
  };
  return saveReport(who, projectId, "backlinks", domain, data, s.cost + d.cost + l.cost);
}

// ---------- AI visibility ----------

export type AiPlatform = "google" | "chat_gpt";
export type AiVisibility = {
  target: string;
  mode: "domain" | "brand";
  platforms: {
    platform: AiPlatform;
    mentions: number | null;
    error?: string;
    answers: { question: string; answer: string; sources: { url: string; domain: string }[]; volume: number | null }[];
  }[];
};

// ChatGPT mention data exists for the US (English) market only.
const CHAT_GPT_MARKET = { locationCode: 2840, languageCode: "en" };

export async function aiVisibility(who: Who, projectId: string | null, target: string, mode: "domain" | "brand", m: Market) {
  const t = mode === "domain" ? { domain: target, include_subdomains: true } : { keyword: target, search_scope: ["answer"] };
  let cost = 0;
  const platforms: AiVisibility["platforms"] = [];
  for (const platform of ["google", "chat_gpt"] as const) {
    const mk = platform === "chat_gpt" ? CHAT_GPT_MARKET : m;
    try {
      const r = await dfs<Any>(
        who,
        "/v3/ai_optimization/llm_mentions/search/live",
        { target: [t], platform, location_code: mk.locationCode, language_code: mk.languageCode, limit: 20 },
        0.13,
      );
      cost += r.cost;
      platforms.push({
        platform,
        mentions: num(r.result?.total_count) ?? r.items.length,
        answers: r.items.map((it: Any) => ({
          question: String(it?.question ?? ""),
          answer: String(it?.answer ?? "").slice(0, 1500),
          sources: (Array.isArray(it?.sources) ? it.sources : []).slice(0, 6).map((s: Any) => ({ url: String(s?.url ?? ""), domain: String(s?.domain ?? "") })),
          volume: num(it?.ai_search_volume),
        })),
      });
    } catch (e) {
      platforms.push({ platform, mentions: null, answers: [], error: e instanceof Error ? e.message : "Failed" });
    }
  }
  if (platforms.every((p) => p.error)) throw new Error(platforms[0].error);
  return saveReport(who, projectId, "ai", reportKey(m, mode, target), { target, mode, platforms } satisfies AiVisibility, cost);
}

// ---------- Page speed (Google Lighthouse) ----------

export type Speed = {
  url: string;
  scores: { performance: number | null; seo: number | null; accessibility: number | null; bestPractices: number | null };
  metrics: { label: string; value: string }[];
  fixes: { title: string; detail: string }[];
};

export async function pageSpeed(who: Who, projectId: string | null, url: string) {
  const r = await dfs<Any>(who, "/v3/on_page/lighthouse/live/json", { url, for_mobile: true }, 0.01);
  const lh = r.result ?? {};
  const cat = lh.categories ?? {};
  const audits = lh.audits ?? {};
  const pct = (v: unknown) => (num(v) == null ? null : Math.round((v as number) * 100));
  const metrics = ["first-contentful-paint", "largest-contentful-paint", "total-blocking-time", "cumulative-layout-shift", "speed-index"]
    .map((k) => audits[k])
    .filter(Boolean)
    .map((a: Any) => ({ label: String(a.title), value: String(a.displayValue ?? "") }));
  const fixes = Object.values(audits as Record<string, Any>)
    .filter((a) => a && typeof a.score === "number" && a.score < 0.9 && (a.details?.type === "opportunity" || a.scoreDisplayMode === "binary"))
    .sort((a, b) => a.score - b.score)
    .slice(0, 12)
    .map((a) => ({ title: String(a.title), detail: String(a.description ?? "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").slice(0, 300) }));
  const data: Speed = {
    url,
    scores: { performance: pct(cat.performance?.score), seo: pct(cat.seo?.score), accessibility: pct(cat.accessibility?.score), bestPractices: pct(cat["best-practices"]?.score) },
    metrics,
    fixes,
  };
  return saveReport(who, projectId, "speed", url, data, r.cost);
}
