"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth";
import { getAccessibleLead } from "@/server/leads/access";
import { SECTIONS, signBrochure } from "@/server/brochure";

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || undefined)
    .optional();

const Input = z.object({
  name: z.string().trim().min(2, "Add your name").max(80),
  phone: opt(30),
  email: opt(120),
  forClient: opt(80),
  headline: opt(90),
  note: opt(400),
  currency: z.enum(["AED", "USD"]),
  sections: z.array(z.enum(Object.keys(SECTIONS) as [keyof typeof SECTIONS, ...(keyof typeof SECTIONS)[]])),
  cover: z.number().int().min(0).max(4),
});
export type BrochureInput = z.input<typeof Input>;

/** Signs the agent's choices into a shareable link token. */
export async function brochureTokenAction(reellyId: number, input: BrochureInput): Promise<{ token?: string; error?: string }> {
  const session = await requireUser();
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details" };
  if (!Number.isInteger(reellyId) || reellyId <= 0) return { error: "Unknown project" };
  const d = parsed.data;
  return {
    token: signBrochure({
      o: session.org.id,
      u: session.user.id,
      p: reellyId,
      n: d.name,
      ph: d.phone,
      e: d.email,
      f: d.forClient,
      t: d.headline,
      m: d.note,
      c: d.currency,
      s: d.sections.join(""),
      i: d.cover || undefined,
      at: Math.floor(Date.now() / 1000),
    }),
  };
}

/** Records on the lead's timeline that the brochure went out on WhatsApp. */
export async function logBrochureSentAction(leadId: string, projectName: string, url: string) {
  const session = await requireUser();
  const lead = await getAccessibleLead(session, leadId);
  if (!lead) return;
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.insert(schema.activities).values({
      orgId: session.org.id,
      leadId: lead.id,
      userId: session.user.id,
      type: "whatsapp",
      body: `Sent brochure: ${projectName}\n${url}`,
      meta: { brochure: true },
    });
    await tx
      .update(schema.leads)
      .set({
        lastActivityAt: now,
        updatedAt: now,
        firstResponseAt: lead.firstResponseAt ?? now,
        status: lead.status === "new" ? "contacted" : lead.status,
      })
      .where(eq(schema.leads.id, lead.id));
  });
}
