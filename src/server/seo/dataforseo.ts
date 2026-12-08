import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";

/**
 * Orqad AI SEO's one door to DataForSEO (the data behind keyword volumes, rankings, backlinks
 * and AI mentions). Orqad holds one account (DATAFORSEO_LOGIN / DATAFORSEO_PASSWORD); every
 * call is charged to the company that made it and refused once the company reaches the
 * monthly limit the admin set.
 */

export class SeoError extends Error {}

export const seoConfigured = () => Boolean(process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD);

/** First day of this month, UTC. */
export function monthStart(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export async function spentThisMonth(orgId: string) {
  const [r] = await db
    .select({ usd: sql<number>`coalesce(sum(${schema.seoUsage.costUsd}), 0)::float` })
    .from(schema.seoUsage)
    .where(and(eq(schema.seoUsage.orgId, orgId), gte(schema.seoUsage.createdAt, monthStart())));
  return r.usd;
}

export async function budget(orgId: string) {
  const [org] = await db.select({ limit: schema.organizations.seoMonthlyLimitUsd }).from(schema.organizations).where(eq(schema.organizations.id, orgId)).limit(1);
  const spent = await spentThisMonth(orgId);
  const limit = org?.limit ?? 0;
  return { spent, limit, left: Math.max(0, limit - spent) };
}

type Task = { status_code?: number; status_message?: string; cost?: number; result?: unknown[] | null };

/** Friendly words for DataForSEO's task errors. */
function explain(code: number | undefined, message: string | undefined) {
  if (code === 40204 || /subscription|access denied/i.test(message ?? "")) return "This SEO tool isn't included in Orqad AI's data plan yet. Ask the Orqad AI team to switch it on.";
  if (code === 40200 || /balance|payment/i.test(message ?? "")) return "SEO data is paused: Orqad AI's data account needs topping up. The Orqad AI team has been told.";
  if (code === 40501 || /invalid field|invalid value/i.test(message ?? "")) return `That search wasn't accepted (${message}). Check what you typed.`;
  if (code && code >= 50000) return "The SEO data provider is busy. Try again in a minute.";
  return message || "The SEO data provider didn't answer. Try again.";
}

/**
 * One live call. `estimate` is the most it may cost (USD), checked against what the company
 * has left this month before anything is spent.
 */
export async function dfs<T = Record<string, unknown>>(
  who: { orgId: string; userId?: string | null },
  path: string,
  body: Record<string, unknown>,
  estimate: number,
): Promise<{ result: T | null; items: unknown[]; cost: number }> {
  if (!seoConfigured()) throw new SeoError("SEO data isn't connected on this server yet. The Orqad AI team adds it once (DataForSEO login and password).");
  const b = await budget(who.orgId);
  if (b.left < estimate) {
    throw new SeoError(
      b.limit === 0
        ? "Your company has no SEO data allowance yet. Ask the Orqad AI team to set a monthly limit."
        : `This month's SEO data allowance ($${b.limit}) is used up. It resets on the 1st, or ask the Orqad AI team to raise it.`,
    );
  }

  const auth = Buffer.from(`${process.env.DATAFORSEO_LOGIN}:${process.env.DATAFORSEO_PASSWORD}`).toString("base64");
  let res: Response;
  try {
    res = await fetch(`https://api.dataforseo.com${path}`, {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json", "Accept-Encoding": "gzip" },
      body: JSON.stringify([body]),
      signal: AbortSignal.timeout(55_000),
      cache: "no-store",
    });
  } catch {
    throw new SeoError("The SEO data provider took too long to answer. Try again.");
  }
  if (res.status === 401 || res.status === 403) throw new SeoError("Orqad AI's SEO data login was refused. The Orqad AI team needs to check it.");
  if (!res.ok) throw new SeoError(explain(res.status >= 500 ? 50000 : undefined, `HTTP ${res.status}`));
  const json = (await res.json()) as { status_code?: number; status_message?: string; tasks?: Task[] };
  const task = json.tasks?.[0];

  // DataForSEO charges for some failed tasks too, so record whatever it billed.
  const cost = Number(task?.cost ?? 0);
  if (cost > 0) await db.insert(schema.seoUsage).values({ orgId: who.orgId, userId: who.userId ?? null, endpoint: path.replace(/^\/v3\//, ""), costUsd: cost });

  if (json.status_code !== 20000) throw new SeoError(explain(json.status_code, json.status_message));
  if (!task || task.status_code !== 20000) throw new SeoError(explain(task?.status_code, task?.status_message));
  const result = (task.result?.[0] ?? null) as (T & { items?: unknown[] | null }) | null;
  return { result, items: (result?.items ?? []) as unknown[], cost };
}

/** Markets agents in the Gulf sell into. DataForSEO location codes. */
export const MARKETS = [
  { code: 2784, label: "United Arab Emirates" },
  { code: 2682, label: "Saudi Arabia" },
  { code: 2634, label: "Qatar" },
  { code: 2048, label: "Bahrain" },
  { code: 2414, label: "Kuwait" },
  { code: 2512, label: "Oman" },
  { code: 2826, label: "United Kingdom" },
  { code: 2356, label: "India" },
  { code: 2586, label: "Pakistan" },
  { code: 2643, label: "Russia" },
  { code: 2156, label: "China" },
  { code: 2276, label: "Germany" },
  { code: 2840, label: "United States" },
] as const;

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "ar", label: "Arabic" },
  { code: "ru", label: "Russian" },
  { code: "zh-CN", label: "Chinese" },
  { code: "hi", label: "Hindi" },
  { code: "de", label: "German" },
] as const;

export const marketLabel = (code: number) => MARKETS.find((m) => m.code === code)?.label ?? `Location ${code}`;

/** "https://www.Example.ae/path" -> "example.ae" */
export function cleanDomain(input: string) {
  let s = input.trim().toLowerCase();
  if (!s) return "";
  if (!/^https?:\/\//.test(s)) s = `https://${s}`;
  try {
    return new URL(s).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export const DOMAIN_RE = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
