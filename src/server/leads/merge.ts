import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { canManage } from "../auth";
import type { Session } from "../team";
import { leadScope } from "./access";
import { scoreLead } from "./core";
import { groupDuplicates, mergeLeads, sameContact } from "@/lib/duplicates";

const L = schema.leads;

/** Leads that look like the same person, biggest groups first. */
export async function findDuplicates(session: Session) {
  const email = sql`nullif(lower(trim(${L.email})), '')`;
  const seen = db
    .select({
      id: sql<string>`${L.id}`.as("dup_id"),
      byPhone: sql<number>`count(${L.phone}) over (partition by ${L.phone})`.as("by_phone"),
      byEmail: sql<number>`count(${email}) over (partition by ${email})`.as("by_email"),
    })
    .from(L)
    .where(leadScope(session))
    .as("seen");
  const rows = await db
    .select({ lead: L, agent: schema.users.name })
    .from(L)
    .innerJoin(seen, sql`${seen.id} = ${L.id}`)
    .leftJoin(schema.users, eq(schema.users.id, L.assignedToId))
    .where(sql`${seen.byPhone} > 1 or ${seen.byEmail} > 1`)
    .orderBy(desc(L.lastActivityAt))
    .limit(400);
  const agents = new Map(rows.map((r) => [r.lead.id, r.agent]));
  return groupDuplicates(rows.map((r) => r.lead)).map((g) => g.map((lead) => ({ lead, agent: agents.get(lead.id) ?? null }))).sort((a, b) => b.length - a.length);
}

/**
 * Moves everything from one lead onto another, then removes it. The removed lead's details are
 * written on the kept lead's timeline, so nothing is lost.
 */
export async function mergeInto(session: Session, keepId: string, otherId: string): Promise<{ error?: string }> {
  if (!canManage(session.user.role)) return { error: "Only owners and managers can merge leads." };
  if (keepId === otherId) return { error: "Pick two different leads." };
  return db.transaction(async (tx) => {
    // In id order, so two people merging the same pair can't block each other.
    const found = await tx.select().from(L).where(and(leadScope(session), inArray(L.id, [keepId, otherId]))).orderBy(L.id).for("update");
    const keep = found.find((l) => l.id === keepId);
    const other = found.find((l) => l.id === otherId);
    if (!keep || !other) return { error: "One of these leads isn't there any more. Refresh the page." };
    if (!sameContact(keep, other)) return { error: "These leads don't share a phone or email." };

    // Every table that points at a lead.
    for (const t of [
      schema.activities, schema.tasks, schema.notifications, schema.leadConnectionEvents, schema.whatsappMessages,
      schema.metaConnectionEvents, schema.deals, schema.brochures, schema.emailRecipients,
    ]) {
      await tx.update(t).set({ leadId: keep.id }).where(eq(t.leadId, other.id));
    }

    const gained = mergeLeads(keep, other);
    const merged = { ...keep, ...gained };
    await tx
      .update(L)
      .set({
        ...gained,
        score: Math.max(keep.score, other.score, scoreLead(merged)),
        ...(merged.assignedToId ? { pooledAt: null, assignedAt: keep.assignedAt ?? other.assignedAt } : {}),
        updatedAt: new Date(),
      })
      .where(eq(L.id, keep.id));

    const differs = (["name", "phone", "email", "area", "message"] as const).filter((k) => other[k] && other[k] !== merged[k]).map((k) => `${k}: ${other[k]}`);
    await tx.insert(schema.activities).values({
      orgId: session.org.id,
      leadId: keep.id,
      userId: session.user.id,
      type: "note",
      body: `Merged with a duplicate lead.${differs.length ? ` It also had ${differs.join(", ")}.` : ""}`,
      meta: { mergedLead: JSON.parse(JSON.stringify(other)) as Record<string, unknown> },
    });
    await tx.delete(L).where(eq(L.id, other.id));
    return {};
  });
}
