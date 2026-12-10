import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { areaName, getReellyKey, handoverLabel, reellyCatalogue } from "@/server/reelly";

export type DealProject = { id: string; name: string; detail: string };
const P = schema.projects;

async function offplan(orgId: string) {
  const conn = await getReellyKey(orgId);
  if (!conn) return null;
  return reellyCatalogue(conn.key).catch((e) => {
    console.error("deal projects", e instanceof Error ? e.message : e);
    return null;
  });
}

/** The company's own projects first, then every off-plan project in the Reelly catalogue. */
export async function dealProjects(orgId: string): Promise<{ projects: DealProject[]; live: boolean }> {
  const [own, market] = await Promise.all([
    db.select({ id: P.id, name: P.name, developer: P.developer, area: P.area }).from(P).where(eq(P.orgId, orgId)).orderBy(asc(P.name)),
    offplan(orgId),
  ]);
  const line = (developer: string | null, area: string | null) => [developer, area].filter(Boolean).join(", ");
  const have = new Set(own.map((p) => p.name.trim().toLowerCase()));
  return {
    live: market !== null,
    projects: [
      ...own.map((p) => ({ id: p.id, name: p.name, detail: line(p.developer, p.area) })),
      ...(market ?? [])
        .filter((p) => p.name && !have.has(p.name.trim().toLowerCase()))
        .map((p) => ({ id: `reelly:${p.id}`, name: p.name.trim(), detail: line(p.developer, areaName(p)) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    ],
  };
}

/** The saved project for what was picked. An off-plan project is added to the company's own projects first. */
export async function projectForDeal(orgId: string, picked: string): Promise<string | null> {
  const id = /^reelly:(\d+)$/.exec(picked)?.[1];
  if (!id) {
    if (!/^[0-9a-f-]{36}$/i.test(picked)) return null;
    const [p] = await db.select({ id: P.id }).from(P).where(and(eq(P.id, picked), eq(P.orgId, orgId))).limit(1);
    return p?.id ?? null;
  }
  const p = (await offplan(orgId))?.find((x) => String(x.id) === id);
  if (!p) return null;
  const name = p.name.trim();
  const [same] = await db.select({ id: P.id }).from(P).where(and(eq(P.orgId, orgId), sql`lower(trim(${P.name})) = ${name.toLowerCase()}`)).limit(1);
  if (same) return same.id;
  const [made] = await db
    .insert(P)
    .values({ orgId, name, developer: p.developer, area: areaName(p), handover: handoverLabel(p), startingPrice: p.min_price ? Math.round(p.min_price) : null })
    .returning({ id: P.id });
  return made.id;
}
