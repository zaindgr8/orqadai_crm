import "server-only";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { orgHasProduct } from "@/server/products";

/** The signed-in person, for SEO pages and actions (companies with SEO, plus platform admins). */
export async function seoSession() {
  const s = await requireUser();
  if (!orgHasProduct(s.org, "seo") && !s.user.isPlatformAdmin) throw new Error("SEO isn't switched on for your company.");
  return { ...s, manager: canManage(s.user.role) || s.user.isPlatformAdmin, who: { orgId: s.org.id, userId: s.user.id } };
}

export async function findProject(orgId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [p] = await db.select().from(schema.seoProjects).where(and(eq(schema.seoProjects.id, id), eq(schema.seoProjects.orgId, orgId))).limit(1);
  return p ?? null;
}

export async function projectOr404(orgId: string, id: string) {
  const p = await findProject(orgId, id);
  if (!p) notFound();
  return p;
}
