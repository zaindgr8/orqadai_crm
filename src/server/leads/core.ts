/**
 * Lead engine: normalisation, de-duplication, scoring and auto-assignment.
 *
 * Kept free of Next.js imports so it can run from the API, server actions,
 * background workers and the seed script alike.
 */
import { and, asc, eq, notInArray, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../db/schema.ts";
import { SOURCE_LABELS } from "../../lib/labels.ts";
import type { LeadSource, Purpose } from "../db/schema.ts";

export type DB = PostgresJsDatabase<typeof schema>;

export interface LeadInput {
  name: string;
  phone?: string | null;
  email?: string | null;
  source?: LeadSource;
  purpose?: Purpose;
  propertyType?: string | null;
  area?: string | null;
  bedrooms?: number | null;
  budgetMin?: number | null;
  budgetMax?: number | null;
  message?: string | null;
  externalRef?: string | null;
  assignedToId?: string | null;
}

export interface IngestResult {
  leadId: string;
  duplicate: boolean;
  assignedToId: string | null;
}

/**
 * Normalise a phone number to digits including country code.
 * Defaults to UAE (971) for local formats such as 050 123 4567.
 */
export function normalizePhone(raw: string | null | undefined, defaultCountry = "971"): string | null {
  if (!raw) return null;
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = defaultCountry + digits.slice(1);
  else if (digits.length === 9 && digits.startsWith("5")) digits = defaultCountry + digits;
  digits = digits.replace(/\D/g, "");
  return digits.length >= 8 ? digits : null;
}

const SOURCE_WEIGHT: Record<LeadSource, number> = {
  referral: 30,
  walk_in: 28,
  property_finder: 22,
  bayut: 22,
  website: 20,
  whatsapp: 18,
  dubizzle: 15,
  google: 14,
  meta: 10,
  other: 8,
  google_form: 16,
  email: 16,
  qr_code: 14,
  linkedin: 12,
  facebook: 10,
  instagram: 10,
  tiktok: 8,
};

/**
 * Rule-based score v0 (0–100). Will be replaced by the AI scoring model in
 * Phase 3; kept deterministic so agents can understand why a lead is hot.
 */
export function scoreLead(input: LeadInput): number {
  let score = SOURCE_WEIGHT[input.source ?? "other"];
  if (input.phone) score += 15;
  if (input.email) score += 5;
  if (input.budgetMax || input.budgetMin) score += 15;
  if ((input.budgetMax ?? input.budgetMin ?? 0) >= 3_000_000) score += 10;
  if (input.area) score += 8;
  if (input.propertyType) score += 4;
  if (input.bedrooms != null) score += 3;
  if (input.message && input.message.trim().length > 20) score += 5;
  if (input.purpose === "buy" || input.purpose === "sell") score += 5;
  return Math.min(100, score);
}

/** Pick the next agent by round-robin: the active agent assigned longest ago. */
export async function pickNextAgent(db: DB, orgId: string): Promise<string | null> {
  const [next] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(
      and(
        eq(schema.users.orgId, orgId),
        eq(schema.users.isActive, true),
        eq(schema.users.receivesLeads, true),
      ),
    )
    .orderBy(sql`${schema.users.lastAssignedAt} asc nulls first`, asc(schema.users.createdAt))
    .limit(1);
  return next?.id ?? null;
}

/**
 * Create a lead, or attach the enquiry to an existing open lead with the same
 * phone/email. New leads are scored and auto-assigned.
 */
export async function ingestLead(
  db: DB,
  orgId: string,
  input: LeadInput,
  actorUserId: string | null = null,
): Promise<IngestResult> {
  const phone = normalizePhone(input.phone);
  const email = input.email?.trim().toLowerCase() || null;
  const normalized: LeadInput = { ...input, phone, email };

  return db.transaction(async (tx) => {
    // 1. De-duplicate against open leads (same person enquiring from several portals).
    const match = phone ?? email;
    if (match) {
      const [existing] = await tx
        .select({ id: schema.leads.id, assignedToId: schema.leads.assignedToId })
        .from(schema.leads)
        .where(
          and(
            eq(schema.leads.orgId, orgId),
            phone ? eq(schema.leads.phone, phone) : eq(schema.leads.email, email!),
            notInArray(schema.leads.status, ["won", "lost"]),
          ),
        )
        .limit(1);

      if (existing) {
        await tx.insert(schema.activities).values({
          orgId,
          leadId: existing.id,
          userId: actorUserId,
          type: "duplicate",
          body: input.message ?? null,
          meta: { source: input.source ?? "other", externalRef: input.externalRef ?? null },
        });
        await tx
          .update(schema.leads)
          .set({ lastActivityAt: new Date(), updatedAt: new Date() })
          .where(eq(schema.leads.id, existing.id));
        if (existing.assignedToId) {
          await tx.insert(schema.notifications).values({
            orgId,
            userId: existing.assignedToId,
            type: "new_lead",
            leadId: existing.id,
            title: `Repeat enquiry from ${SOURCE_LABELS[input.source ?? "other"]}: ${input.name.trim()}`,
            body: "Your lead is asking again. A good moment to call.",
          });
        }
        return { leadId: existing.id, duplicate: true, assignedToId: existing.assignedToId };
      }
    }

    // 2. Assign (explicit assignee wins, otherwise round-robin).
    const assignedToId = input.assignedToId ?? (await pickNextAgent(tx as unknown as DB, orgId));

    const [lead] = await tx
      .insert(schema.leads)
      .values({
        orgId,
        name: input.name.trim(),
        phone,
        email,
        source: input.source ?? "other",
        purpose: input.purpose ?? "buy",
        propertyType: input.propertyType ?? null,
        area: input.area ?? null,
        bedrooms: input.bedrooms ?? null,
        budgetMin: input.budgetMin ?? null,
        budgetMax: input.budgetMax ?? null,
        message: input.message ?? null,
        externalRef: input.externalRef ?? null,
        score: scoreLead(normalized),
        assignedToId,
      })
      .returning({ id: schema.leads.id });

    await tx.insert(schema.activities).values({
      orgId,
      leadId: lead.id,
      userId: actorUserId,
      type: "created",
      body: input.message ?? null,
      meta: { source: input.source ?? "other" },
    });

    if (assignedToId) {
      await tx
        .update(schema.users)
        .set({ lastAssignedAt: new Date() })
        .where(eq(schema.users.id, assignedToId));
      await tx.insert(schema.activities).values({
        orgId,
        leadId: lead.id,
        userId: actorUserId,
        type: "assignment",
        meta: { toUserId: assignedToId, auto: !input.assignedToId },
      });
      // Speed-to-lead: every new lead gets a "call within 15 minutes" task.
      await tx.insert(schema.tasks).values({
        orgId,
        leadId: lead.id,
        assignedToId,
        title: `Call ${input.name.trim()} · new ${SOURCE_LABELS[input.source ?? "other"]} lead`,
        type: "call",
        dueAt: new Date(Date.now() + 15 * 60 * 1000),
        priority: "high",
      });
      // Tell the agent right away (shown in the notifications bell).
      await tx.insert(schema.notifications).values({
        orgId,
        userId: assignedToId,
        type: "new_lead",
        leadId: lead.id,
        title: `New lead from ${SOURCE_LABELS[input.source ?? "other"]}: ${input.name.trim()}`,
        body: [input.bedrooms != null ? `${input.bedrooms}-bed` : null, input.propertyType, input.area].filter(Boolean).join(", ") || "Call within 15 minutes",
      });
    }

    return { leadId: lead.id, duplicate: false, assignedToId };
  });
}
