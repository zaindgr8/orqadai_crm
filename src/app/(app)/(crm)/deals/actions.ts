"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { inTeam } from "@/server/team";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { getAccessibleLead } from "@/server/leads/access";
import { dealProjects, projectForDeal } from "./projects";
import { getAccessibleDeal } from "@/server/deals";

export type DealFormState = { error?: string } | undefined;

const text = z.string().trim().transform((v) => (v === "" ? null : v)).nullable().optional();
const money = z
  .string()
  .trim()
  .transform((v) => Number(v.replace(/[,\s]/g, "")))
  .pipe(z.number().int("Use whole numbers").min(1, "Enter the deal value"));
const pct = (max: number) =>
  z
    .string()
    .trim()
    .transform((v) => (v === "" ? 0 : Number(v)))
    .pipe(z.number().min(0).max(max));

const DealForm = z.object({
  leadId: text,
  title: z.string().trim().min(1, "Give the deal a name, e.g. the unit and building"),
  type: z.enum(schema.dealTypeEnum.enumValues),
  dealValue: money,
  commissionPct: pct(100),
  agentSharePct: pct(100),
  coBroker: text,
  // The browser leaves this out when there is no co-broker.
  coBrokerSharePct: pct(100).optional().default(0),
  agentId: text,
  projectId: text,
  invoiceNo: text,
  bookedAt: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the booking date"),
  notes: text,
});

/** Projects for the deal form's list. */
export async function dealProjectsAction() {
  const session = await requireUser();
  return dealProjects(session.org.id);
}

export async function createDealAction(_: DealFormState, formData: FormData): Promise<DealFormState> {
  const session = await requireUser();
  const parsed = DealForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form" };
  const f = parsed.data;
  const manager = canManage(session.user.role);

  const lead = f.leadId ? await getAccessibleLead(session, f.leadId) : null;
  if (f.leadId && !lead) return { error: "That lead was not found" };

  let agentId = manager ? (f.agentId ?? lead?.assignedToId ?? session.user.id) : session.user.id;
  if (manager && agentId) {
    const [member] = await db.select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.id, agentId), eq(schema.users.orgId, session.org.id), inTeam(session, schema.users.id))).limit(1);
    if (!member) agentId = session.user.id;
  }
  const projectId = f.projectId ? await projectForDeal(session.org.id, f.projectId) : null;
  if (f.projectId && !projectId) return { error: "That project couldn't be found. Pick it from the list again." };

  const commissionBps = Math.round(f.commissionPct * 100);
  const commission = Math.round((f.dealValue * commissionBps) / 10_000);
  const bookedAt = new Date(`${f.bookedAt}T12:00:00+04:00`);
  const now = new Date();

  const [deal] = await db.transaction(async (tx) => {
    const rows = await tx
      .insert(schema.deals)
      .values({
        orgId: session.org.id,
        leadId: lead?.id ?? null,
        agentId,
        projectId,
        title: f.title,
        type: f.type,
        dealValue: f.dealValue,
        commissionBps,
        commission,
        agentSharePct: Math.round(f.agentSharePct),
        coBroker: f.coBroker ?? null,
        coBrokerSharePct: f.coBroker ? Math.round(f.coBrokerSharePct) : 0,
        invoiceNo: f.invoiceNo ?? null,
        notes: f.notes ?? null,
        bookedAt,
        stage: f.invoiceNo ? "invoiced" : "booked",
        invoicedAt: f.invoiceNo ? now : null,
      })
      .returning();
    // Booking a deal closes the lead.
    if (lead && lead.status !== "won") {
      await tx
        .update(schema.leads)
        .set({ status: "won", lostReason: null, updatedAt: now, lastActivityAt: now, firstResponseAt: lead.firstResponseAt ?? now })
        .where(eq(schema.leads.id, lead.id));
      await tx.insert(schema.activities).values({
        orgId: session.org.id,
        leadId: lead.id,
        userId: session.user.id,
        type: "status_change",
        meta: { from: lead.status, to: "won", dealId: rows[0].id },
      });
    }
    return rows;
  });

  revalidatePath("/deals");
  revalidatePath("/dashboard");
  if (lead) revalidatePath(`/leads/${lead.id}`);
  redirect(`/deals?added=${deal.id}`);
}

const Stage = z.enum(schema.dealStageEnum.enumValues);

export async function setDealStageAction(dealId: string, formData: FormData) {
  const session = await requireUser();
  const deal = await getAccessibleDeal(session, dealId);
  if (!deal) return;
  const stage = Stage.parse(formData.get("stage"));
  const invoiceNo = String(formData.get("invoiceNo") ?? "").trim() || deal.invoiceNo;
  const now = new Date();
  await db
    .update(schema.deals)
    .set({
      stage,
      invoiceNo,
      invoicedAt: stage === "invoiced" || stage === "collected" ? (deal.invoicedAt ?? now) : deal.invoicedAt,
      collectedAt: stage === "collected" ? (deal.collectedAt ?? now) : stage === "cancelled" ? null : deal.collectedAt,
      updatedAt: now,
    })
    .where(eq(schema.deals.id, deal.id));
  revalidatePath("/deals");
  revalidatePath("/dashboard");
}
