import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "./db";
import type { BrochureCopy, BrochureDesign } from "@/lib/brochure-design";

/**
 * Agent-branded brochures. Shared links are short codes (/b/{code}) backed by the brochures
 * table, so every open is recorded and traced to the lead it was sent to. The live preview in
 * the builder uses signed tokens instead (/b/{token}), so typing never creates rows.
 */
export const SECTIONS = {
  k: "Key facts and timeline",
  h: "Why this project (written by AI)",
  a: "About the project",
  g: "Photo gallery",
  m: "Amenities",
  u: "Prices and floor plans",
  v: "Prices compared with the area",
  p: "Payment plan",
  l: "Location and nearby",
  n: "Masterplan",
  d: "About the developer",
  y: "About you (your agent profile)",
} as const;
export type SectionKey = keyof typeof SECTIONS;

export type Brochure = {
  /** org id */ o: string;
  /** agent user id */ u: string;
  /** Reelly project id */ p: number;
  /** agent name as shown */ n: string;
  /** agent phone */ ph?: string;
  /** agent email */ e?: string;
  /** client the brochure is prepared for */ f?: string;
  /** headline */ t?: string;
  /** personal note */ m?: string;
  /** currency */ c: "AED" | "USD";
  /** sections, as a string of SectionKey letters */ s: string;
  /** cover photo index in the gallery */ i?: number;
  /** design */ d?: BrochureDesign;
  /** brand colour, #rrggbb */ a?: string;
  /** words written by AI and checked by the agent */ x?: BrochureCopy;
  /** issued at, seconds */ at: number;
};

function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return createHash("sha256").update(`propmate:brochure:${s}`).digest();
}

function sign(body: string) {
  return createHmac("sha256", key()).update(body).digest("base64url").slice(0, 22);
}

export function signBrochure(b: Brochure) {
  const body = Buffer.from(JSON.stringify(b)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function readBrochure(token: string): Brochure | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(sign(body));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const b = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Brochure;
    return typeof b.o === "string" && typeof b.u === "string" && Number.isInteger(b.p) ? b : null;
  } catch {
    return null;
  }
}

export const USD_PEG = 3.6725;

const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newCode(len = 8) {
  const bytes = randomBytes(len);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

/** The short link for these settings (and lead), reusing an existing one when nothing changed. */
export async function saveBrochure(b: Brochure, projectName: string, leadId: string | null) {
  const { at: _at, ...settings } = b;
  void _at;
  const fingerprint = createHash("sha256").update(JSON.stringify({ settings, leadId })).digest("base64url").slice(0, 32);
  const B = schema.brochures;
  for (let attempt = 0; attempt < 3; attempt++) {
    const [row] = await db
      .insert(B)
      .values({ orgId: b.o, userId: b.u, leadId, code: newCode(), reellyProjectId: b.p, projectName, settings, fingerprint })
      .onConflictDoNothing()
      .returning({ code: B.code });
    if (row) return row.code;
    const [existing] = await db.select({ code: B.code }).from(B).where(and(eq(B.userId, b.u), eq(B.fingerprint, fingerprint))).limit(1);
    if (existing) return existing.code;
    // Otherwise the random code collided; try another.
  }
  throw new Error("Could not create a brochure link");
}

export async function brochureByCode(code: string) {
  if (!/^[A-Za-z0-9]{6,16}$/.test(code)) return null;
  const [row] = await db.select().from(schema.brochures).where(eq(schema.brochures.code, code)).limit(1);
  if (!row) return null;
  return { row, b: { ...(row.settings as Omit<Brochure, "at">), at: Math.floor(row.createdAt.getTime() / 1000) } as Brochure };
}

/** Link-preview fetchers (WhatsApp, Facebook, Slack…) are not the client opening it. */
export function isPreviewBot(ua: string) {
  return !ua || /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|discord|skype|linkedin|twitter|embedly|vercel|headless|curl|wget|python|node-fetch/i.test(ua);
}

/** Open notifications and timeline entries at most once per half hour per brochure. */
const QUIET_MS = 30 * 60 * 1000;

export async function recordBrochureView(row: schema.Brochure, ua: string) {
  const now = new Date();
  const device = /mobile|android|iphone|ipad/i.test(ua) ? "mobile" : "desktop";
  const loud = !row.lastViewedAt || now.getTime() - row.lastViewedAt.getTime() > QUIET_MS;
  await db.transaction(async (tx) => {
    await tx.insert(schema.brochureViews).values({ brochureId: row.id, device, viewedAt: now });
    const [{ views }] = await tx
      .update(schema.brochures)
      .set({ views: sql`${schema.brochures.views} + 1`, lastViewedAt: now })
      .where(eq(schema.brochures.id, row.id))
      .returning({ views: schema.brochures.views });
    if (!loud) return;

    let who = "Someone";
    if (row.leadId) {
      const [lead] = await tx.select({ name: schema.leads.name }).from(schema.leads).where(eq(schema.leads.id, row.leadId)).limit(1);
      if (lead) {
        who = lead.name;
        await tx.insert(schema.activities).values({
          orgId: row.orgId,
          leadId: row.leadId,
          type: "brochure_view",
          body: null,
          meta: { project: row.projectName, views, device, code: row.code },
        });
      }
    }
    await tx.insert(schema.notifications).values({
      orgId: row.orgId,
      userId: row.userId,
      type: "brochure_view",
      title: `${who} opened your ${row.projectName} brochure`,
      body: views > 1 ? `Opened ${views} times so far, on ${device}. A good moment to call.` : `First open, on ${device}. A good moment to call.`,
      leadId: row.leadId,
    });
  });
}
