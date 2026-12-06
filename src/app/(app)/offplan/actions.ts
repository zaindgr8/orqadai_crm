"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ilike } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth";
import { areaName, getReellyKey, handoverLabel, paymentPlanSummary, reellyProject } from "@/server/reelly";

/** Copy a Reelly project into the company's own Projects, so agents can add units and record deals on it. */
export async function importReellyProjectAction(reellyId: number) {
  const s = await requireUser();
  const conn = await getReellyKey(s.org.id);
  if (!conn) redirect("/integrations/reelly");
  const p = await reellyProject(conn.key, reellyId);

  const [existing] = await db
    .select({ id: schema.projects.id })
    .from(schema.projects)
    .where(and(eq(schema.projects.orgId, s.org.id), ilike(schema.projects.name, p.name)))
    .limit(1);
  if (existing) redirect(`/projects/${existing.id}`);

  const status: schema.ProjectStatus =
    p.construction_status === "completed" ? "ready" : p.construction_status === "under_construction" ? "under_construction" : "off_plan";
  const plan = p.payment_plans?.[0];
  const [row] = await db
    .insert(schema.projects)
    .values({
      orgId: s.org.id,
      name: p.name,
      developer: p.developer,
      area: areaName(p),
      status,
      handover: handoverLabel(p),
      paymentPlan: plan ? paymentPlanSummary(plan).join(" · ").slice(0, 500) : null,
      startingPrice: p.min_price ? Math.round(p.min_price) : null,
      description: `${(p.short_description ?? p.overview ?? "").replace(/#+\s*/g, "").slice(0, 1500)}\n\nSource: Reelly project #${p.id}`.trim(),
    })
    .returning({ id: schema.projects.id });
  revalidatePath("/projects");
  redirect(`/projects/${row.id}`);
}
