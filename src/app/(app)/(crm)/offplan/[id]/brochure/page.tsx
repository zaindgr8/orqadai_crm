import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, isNotNull, notInArray } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth";
import { leadScope } from "@/server/leads/access";
import { areaName, getReellyKey, projectGallery, ReellyError, reellyProject, type ReellyProjectDetail } from "@/server/reelly";
import { SECTIONS } from "@/server/brochure";
import { timeAgo } from "@/lib/labels";
import { BrochureBuilder } from "./builder";

export const metadata: Metadata = { title: "Create brochure" };

export default async function BrochureBuilderPage({ params }: PageProps<"/offplan/[id]/brochure">) {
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

  const L = schema.leads;
  const leads = await db
    .select({ id: L.id, name: L.name, phone: L.phone })
    .from(L)
    .where(and(leadScope(session), notInArray(L.status, ["won", "lost"]), isNotNull(L.phone)))
    .orderBy(desc(L.updatedAt))
    .limit(300);

  const B = schema.brochures;
  const shared = await db
    .select({ code: B.code, leadId: B.leadId, leadName: L.name, views: B.views, lastViewedAt: B.lastViewedAt, createdAt: B.createdAt })
    .from(B)
    .leftJoin(L, eq(L.id, B.leadId))
    .where(and(eq(B.userId, session.user.id), eq(B.reellyProjectId, reellyId)))
    .orderBy(desc(B.createdAt))
    .limit(20);

  // Only offer sections this project has data for.
  const has: Record<string, boolean> = {
    g: projectGallery(p).length > 1,
    k: true,
    p: (p.payment_plans?.length ?? 0) > 0,
    u: (p.typical_units?.length ?? 0) > 0,
    l: !!(p.location?.latitude && p.location?.longitude),
    a: !!(p.overview || p.short_description),
  };
  const sections = (Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]).filter((k) => has[k]).map((k) => ({ key: k, label: SECTIONS[k] }));

  return (
    <>
      <Link href={`/offplan/${p.id}`} className="text-sm text-slate-500 hover:text-ink">← {p.name}</Link>
      <div className="mt-4">
        <h1 className="text-2xl font-bold">Your brochure for {p.name}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {areaName(p)}{p.developer ? ` · by ${p.developer}` : ""}. Add your details, choose what to show, then share the link or save it as a PDF. Clients see your name and number, not ours.
        </p>
      </div>
      <BrochureBuilder
        project={{ id: p.id, name: p.name, photos: projectGallery(p) }}
        defaults={{
          name: session.user.name,
          phone: session.user.phone ?? "",
          email: session.user.email,
          currency: session.org.currency === "USD" ? "USD" : "AED",
        }}
        sections={sections}
        shared={shared.map((x) => ({
          code: x.code,
          leadId: x.leadId,
          leadName: x.leadName,
          views: x.views,
          lastViewed: x.lastViewedAt ? timeAgo(x.lastViewedAt) : null,
          created: timeAgo(x.createdAt),
        }))}
        leads={leads.map((l) => ({ id: l.id, name: l.name, phone: l.phone! }))}
      />
    </>
  );
}
