"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth";
import { getAccessibleLead } from "@/server/leads/access";
import { getReellyKey, reellyDeveloper, reellyProject } from "@/server/reelly";
import { AUDIENCES, writeBrochure, type Audience, type BrochureDraft } from "@/server/brochure-ai";
import { DESIGNS, type BrochureDesign } from "@/lib/brochure-design";
import { saveBrochure, SECTIONS, signBrochure, type Brochure } from "@/server/brochure";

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
  note: opt(700),
  design: z.enum(Object.keys(DESIGNS) as [BrochureDesign, ...BrochureDesign[]]).default("classic"),
  accent: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  tagline: opt(140),
  highlights: z.array(z.object({ title: z.string().trim().max(50), text: z.string().trim().max(180) })).max(4).optional(),
  about: opt(1100),
  location: opt(400),
  currency: z.enum(["AED", "USD"]),
  sections: z.array(z.enum(Object.keys(SECTIONS) as [keyof typeof SECTIONS, ...(keyof typeof SECTIONS)[]])),
  cover: z.number().int().min(0).max(39),
});
export type BrochureInput = z.input<typeof Input>;

function toBrochure(session: Awaited<ReturnType<typeof requireUser>>, reellyId: number, d: z.output<typeof Input>): Brochure {
  const highlights = d.highlights?.filter((h) => h.title && h.text);
  const x = { tagline: d.tagline, highlights: highlights?.length ? highlights : undefined, about: d.about, location: d.location };
  return {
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
    d: d.design,
    a: d.accent,
    x: Object.values(x).some(Boolean) ? x : undefined,
    at: Math.floor(Date.now() / 1000),
  };
}

/** AI writes the brochure's words from the project's own facts, for this client. */
export async function writeBrochureAction(
  reellyId: number,
  opts: { audience: Audience; client?: string; leadId?: string; brief?: string },
): Promise<{ draft?: BrochureDraft; by?: string; notice?: string; error?: string }> {
  const session = await requireUser();
  const parsed = z
    .object({ audience: z.enum(Object.keys(AUDIENCES) as [Audience, ...Audience[]]), client: opt(80), leadId: z.uuid().optional(), brief: opt(300) })
    .safeParse(opts);
  if (!parsed.success || !Number.isInteger(reellyId) || reellyId <= 0) return { error: "Check the details and try again." };
  const conn = await getReellyKey(session.org.id);
  if (!conn) return { error: "Connect Reelly first." };
  const lead = parsed.data.leadId ? await getAccessibleLead(session, parsed.data.leadId) : null;
  try {
    const p = await reellyProject(conn.key, reellyId);
    const dev = await reellyDeveloper(conn.key, p.developer);
    return await writeBrochure({ orgId: session.org.id, userId: session.user.id, orgName: session.org.name }, p, dev, {
        audience: parsed.data.audience,
        client: parsed.data.client,
        brief: parsed.data.brief,
        lead: lead ? [`wants to ${lead.purpose}`, lead.propertyType, lead.bedrooms != null && `${lead.bedrooms} bedrooms`, lead.area && `interested in ${lead.area}`].filter(Boolean).join(", ") : undefined,
      });
  } catch (e) {
    console.error("brochure: write failed", e instanceof Error ? e.message : e);
    return { error: "Couldn't write the brochure just now. Try again." };
  }
}

/** Signs the agent's choices into a token for the live preview (nothing is stored). */
export async function brochureTokenAction(reellyId: number, input: BrochureInput): Promise<{ token?: string; error?: string }> {
  const session = await requireUser();
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details" };
  if (!Number.isInteger(reellyId) || reellyId <= 0) return { error: "Unknown project" };
  return { token: signBrochure(toBrochure(session, reellyId, parsed.data)) };
}

/**
 * The tracked short link to share. With a lead, opens are logged on that lead's timeline and the
 * send itself is logged as a WhatsApp touch.
 */
export async function shareBrochureAction(
  reellyId: number,
  projectName: string,
  input: BrochureInput,
  leadId?: string,
): Promise<{ code?: string; error?: string }> {
  const session = await requireUser();
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details" };
  if (!Number.isInteger(reellyId) || reellyId <= 0) return { error: "Unknown project" };
  const lead = leadId ? await getAccessibleLead(session, leadId) : null;
  if (leadId && !lead) return { error: "Lead not found" };

  const name = projectName.slice(0, 120);
  const code = await saveBrochure(toBrochure(session, reellyId, parsed.data), name, lead?.id ?? null);

  if (lead) {
    const now = new Date();
    await db.transaction(async (tx) => {
      await tx.insert(schema.activities).values({
        orgId: session.org.id,
        leadId: lead.id,
        userId: session.user.id,
        type: "whatsapp",
        body: `Sent brochure: ${name}`,
        meta: { brochure: code },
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
  return { code };
}
