"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { and, count, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { findProject, seoSession } from "@/server/seo/access";
import { cleanDomain, DOMAIN_RE, LANGUAGES, MARKETS, SeoError } from "@/server/seo/dataforseo";
import { aiVisibility, backlinks, competitors, domainOverview, keywordGap, keywordResearch, pageSpeed, saveReport } from "@/server/seo/tools";
import { auditSite, publicUrl } from "@/server/seo/audit";
import { checkPosition, recordCheck, runRankChecks } from "@/server/seo/rank";

export type SeoState = { error?: string; ok?: string } | undefined;

const fail = (e: unknown): SeoState => {
  if (e instanceof SeoError) return { error: e.message };
  console.error("seo", e);
  return { error: e instanceof Error && e.message.length < 200 ? e.message : "Something went wrong. Try again." };
};

// ---------- Projects ----------

const ProjectForm = z.object({
  name: z.string().trim().min(1, "Give the project a name.").max(80),
  domain: z.string().transform(cleanDomain).refine((d) => DOMAIN_RE.test(d), "Enter your website, e.g. marinaheights.ae"),
  brand: z.string().trim().max(80).optional(),
  locationCode: z.coerce.number().refine((n) => MARKETS.some((m) => m.code === n), "Choose a market."),
  languageCode: z.string().refine((l) => LANGUAGES.some((x) => x.code === l), "Choose a language."),
  competitors: z.string().optional(),
});

function readProject(fd: FormData) {
  return ProjectForm.safeParse({
    name: fd.get("name"),
    domain: String(fd.get("domain") ?? ""),
    brand: fd.get("brand") || undefined,
    locationCode: fd.get("locationCode"),
    languageCode: fd.get("languageCode"),
    competitors: fd.get("competitors") || undefined,
  });
}

const domainList = (s?: string) => [...new Set((s ?? "").split(/[\s,]+/).map(cleanDomain).filter((d) => DOMAIN_RE.test(d)))].slice(0, 10);

export async function createProjectAction(_: SeoState, fd: FormData): Promise<SeoState> {
  const s = await seoSession();
  if (!s.manager) return { error: "Only owners and managers can add websites." };
  const p = readProject(fd);
  if (!p.success) return { error: p.error.issues[0].message };
  const [row] = await db
    .insert(schema.seoProjects)
    .values({ orgId: s.org.id, name: p.data.name, domain: p.data.domain, brand: p.data.brand ?? null, locationCode: p.data.locationCode, languageCode: p.data.languageCode, competitors: domainList(p.data.competitors).filter((d) => d !== p.data.domain), createdById: s.user.id })
    .returning({ id: schema.seoProjects.id });
  redirect(`/seo/${row.id}`);
}

export async function updateProjectAction(id: string, _: SeoState, fd: FormData): Promise<SeoState> {
  const s = await seoSession();
  if (!s.manager) return { error: "Only owners and managers can change this." };
  if (!(await findProject(s.org.id, id))) return { error: "Project not found." };
  const p = readProject(fd);
  if (!p.success) return { error: p.error.issues[0].message };
  await db
    .update(schema.seoProjects)
    .set({ name: p.data.name, domain: p.data.domain, brand: p.data.brand ?? null, locationCode: p.data.locationCode, languageCode: p.data.languageCode, competitors: domainList(p.data.competitors).filter((d) => d !== p.data.domain) })
    .where(and(eq(schema.seoProjects.id, id), eq(schema.seoProjects.orgId, s.org.id)));
  revalidatePath(`/seo/${id}`, "layout");
  return { ok: "Saved." };
}

export async function deleteProjectAction(id: string) {
  const s = await seoSession();
  if (!s.manager) return;
  await db.delete(schema.seoProjects).where(and(eq(schema.seoProjects.id, id), eq(schema.seoProjects.orgId, s.org.id)));
  redirect("/seo");
}

export async function addCompetitorAction(id: string, domain: string): Promise<SeoState> {
  const s = await seoSession();
  const p = await findProject(s.org.id, id);
  if (!p) return { error: "Project not found." };
  const d = cleanDomain(domain);
  if (!DOMAIN_RE.test(d) || d === p.domain) return { error: "That isn't a competitor's website." };
  if (!p.competitors.includes(d)) {
    await db.update(schema.seoProjects).set({ competitors: [...p.competitors, d].slice(0, 10) }).where(eq(schema.seoProjects.id, p.id));
  }
  revalidatePath(`/seo/${id}`, "layout");
  return { ok: `${d} added to your competitors.` };
}

// ---------- Running the tools ----------

export type Tool = "overview" | "competitors" | "gap" | "backlinks" | "audit" | "speed" | "ai";

/** Run one paid (or free) SEO tool for a project; the page then shows the saved report. */
export async function runToolAction(id: string, tool: Tool, arg?: string): Promise<SeoState> {
  try {
    const s = await seoSession();
    const p = await findProject(s.org.id, id);
    if (!p) return { error: "Project not found." };
    switch (tool) {
      case "overview":
        await domainOverview(s.who, p.id, p.domain, p);
        break;
      case "competitors":
        await competitors(s.who, p.id, p.domain, p);
        break;
      case "gap": {
        const rival = cleanDomain(arg ?? "");
        if (!DOMAIN_RE.test(rival)) return { error: "Choose a competitor." };
        await keywordGap(s.who, p.id, p.domain, rival, p);
        break;
      }
      case "backlinks":
        await backlinks(s.who, p.id, p.domain);
        break;
      case "audit":
        await saveReport(s.who, p.id, "audit", p.domain, await auditSite(p.domain), 0);
        break;
      case "speed": {
        const url = arg?.trim() || `https://${p.domain}/`;
        const u = await publicUrl(url);
        if (!u || cleanDomain(u.hostname) !== p.domain) return { error: `Test a page on ${p.domain}.` };
        await pageSpeed(s.who, p.id, u.toString());
        break;
      }
      case "ai": {
        const mode = arg === "brand" ? "brand" : "domain";
        if (mode === "brand" && !p.brand) return { error: "Add your brand name in the project settings first." };
        await aiVisibility(s.who, p.id, mode === "brand" ? p.brand! : p.domain, mode, p);
        break;
      }
    }
    revalidatePath(`/seo/${id}`, "layout");
    return { ok: "Done." };
  } catch (e) {
    return fail(e);
  }
}

// ---------- Keyword research ----------

export async function keywordResearchAction(_: SeoState, fd: FormData): Promise<SeoState> {
  const seed = String(fd.get("q") ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  const loc = Number(fd.get("loc"));
  const lang = String(fd.get("lang") ?? "en");
  const projectId = String(fd.get("p") ?? "");
  if (seed.length < 2 || seed.length > 80) return { error: "Type a keyword, e.g. \"apartments for sale in dubai marina\"." };
  if (!MARKETS.some((m) => m.code === loc) || !LANGUAGES.some((l) => l.code === lang)) return { error: "Choose a market and language." };
  try {
    const s = await seoSession();
    const p = projectId ? await findProject(s.org.id, projectId) : null;
    await keywordResearch(s.who, p?.id ?? null, seed, { locationCode: loc, languageCode: lang });
  } catch (e) {
    return fail(e);
  }
  const qs = new URLSearchParams({ q: seed, loc: String(loc), lang, ...(projectId ? { p: projectId } : {}) });
  redirect(`/seo/keywords?${qs}`);
}

// ---------- Rank tracking ----------

/** Track keywords for a project. The first check runs straight after. */
export async function trackKeywordsAction(id: string, keywords: string[], volumes: Record<string, number | null> = {}): Promise<SeoState> {
  const s = await seoSession();
  const p = await findProject(s.org.id, id);
  if (!p) return { error: "Project not found." };
  const list = [...new Set(keywords.map((k) => k.trim().toLowerCase().replace(/\s+/g, " ")).filter((k) => k.length >= 2 && k.length <= 80))].slice(0, 100);
  if (!list.length) return { error: "Add at least one keyword." };
  const [{ n }] = await db.select({ n: count() }).from(schema.seoKeywords).where(eq(schema.seoKeywords.projectId, p.id));
  if (n + list.length > 200) return { error: `A project can track up to 200 keywords (it has ${n}).` };
  const added = await db
    .insert(schema.seoKeywords)
    .values(list.map((keyword) => ({ orgId: s.org.id, projectId: p.id, keyword, searchVolume: volumes[keyword] ?? null })))
    .onConflictDoNothing()
    .returning({ id: schema.seoKeywords.id });
  after(() => runRankChecks(s.org.id, { force: true }).catch((e) => console.error("seo rank checks", e)));
  revalidatePath(`/seo/${id}`, "layout");
  return { ok: added.length ? `Tracking ${added.length} new keyword${added.length > 1 ? "s" : ""}. First positions appear within a few minutes.` : "Those keywords are already tracked." };
}

export async function trackFromFormAction(id: string, _: SeoState, fd: FormData): Promise<SeoState> {
  return trackKeywordsAction(id, String(fd.get("keywords") ?? "").split(/\n|,/));
}

export async function recheckKeywordAction(keywordId: string): Promise<SeoState> {
  try {
    const s = await seoSession();
    const [row] = await db
      .select({ k: schema.seoKeywords, p: schema.seoProjects })
      .from(schema.seoKeywords)
      .innerJoin(schema.seoProjects, eq(schema.seoProjects.id, schema.seoKeywords.projectId))
      .where(and(eq(schema.seoKeywords.id, keywordId), eq(schema.seoKeywords.orgId, s.org.id)))
      .limit(1);
    if (!row) return { error: "Keyword not found." };
    await recordCheck(row.k, await checkPosition(s.who, row.k.keyword, row.p.domain, row.p));
    revalidatePath(`/seo/${row.p.id}`, "layout");
    return { ok: "Checked." };
  } catch (e) {
    return fail(e);
  }
}

export async function removeKeywordsAction(projectId: string, ids: string[]) {
  const s = await seoSession();
  if (!ids.length) return;
  await db.delete(schema.seoKeywords).where(and(eq(schema.seoKeywords.orgId, s.org.id), eq(schema.seoKeywords.projectId, projectId), inArray(schema.seoKeywords.id, ids)));
  revalidatePath(`/seo/${projectId}`, "layout");
}
