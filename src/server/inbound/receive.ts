import "server-only";
import { randomBytes } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { ingestLead } from "../leads/core";
import type { ParsedLead } from "./parse";

/** Domain that receives companies' lead emails, e.g. leads.propmate.devmatesolutions.com. */
export const inboundDomain = () => process.env.INBOUND_EMAIL_DOMAIN?.trim().toLowerCase() || null;

export function emailAddress(c: Pick<schema.LeadConnection, "token">) {
  const d = inboundDomain();
  return d ? `${c.token}@${d}` : null;
}

export function webhookUrl(origin: string, c: Pick<schema.LeadConnection, "token">) {
  return `${origin}/api/hooks/${c.token}`;
}

/** New unguessable token. Email tokens start with the company name so the address is recognisable. */
export function newConnectionToken(kind: schema.ConnectionKind, orgSlug: string) {
  if (kind === "lead_email") {
    const base = orgSlug.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "leads";
    return `${base}-${randomBytes(5).toString("hex")}`;
  }
  return `wh_${randomBytes(18).toString("base64url")}`;
}

export const newGoogleKey = () => randomBytes(12).toString("hex");

export async function findConnection(token: string) {
  const [row] = await db
    .select({ c: schema.leadConnections, org: schema.organizations })
    .from(schema.leadConnections)
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.leadConnections.orgId))
    .where(eq(schema.leadConnections.token, token.toLowerCase().startsWith("wh_") ? token : token.toLowerCase()))
    .limit(1);
  return row ?? null;
}

async function log(c: schema.LeadConnection, outcome: string, summary: string, opts: { leadId?: string | null; detail?: string | null } = {}) {
  await db.insert(schema.leadConnectionEvents).values({ connectionId: c.id, orgId: c.orgId, outcome, summary: summary.slice(0, 300), leadId: opts.leadId ?? null, detail: opts.detail?.slice(0, 2000) ?? null });
  await db
    .update(schema.leadConnections)
    .set({ eventCount: sql`${schema.leadConnections.eventCount} + 1`, lastEventAt: new Date() })
    .where(eq(schema.leadConnections.id, c.id));
  // Keep the last 100 events per connection.
  await db.execute(sql`delete from lead_connection_events where connection_id = ${c.id} and id not in (select id from lead_connection_events where connection_id = ${c.id} order by created_at desc limit 100)`);
}

export const logFailure = (c: schema.LeadConnection, summary: string, detail?: string) => log(c, "failed", summary, { detail });
export const logConfirmation = (c: schema.LeadConnection, summary: string, detail: string) => log(c, "confirmation", summary, { detail });
export const logTest = (c: schema.LeadConnection, summary: string) => log(c, "test", summary);

/** Create (or merge) the lead and record what happened. */
export async function receiveLead(c: schema.LeadConnection, lead: ParsedLead) {
  const r = await ingestLead(db, c.orgId, {
    name: lead.name,
    phone: lead.phone ?? null,
    email: lead.email ?? null,
    source: lead.source,
    purpose: lead.purpose,
    propertyType: lead.propertyType ?? null,
    area: lead.area ?? null,
    bedrooms: lead.bedrooms ?? null,
    budgetMax: lead.budgetMax ?? null,
    message: lead.message ?? null,
    externalRef: lead.externalRef ?? null,
  });
  await log(c, r.duplicate ? "duplicate" : "lead", r.duplicate ? `${lead.name}: repeat enquiry added to the open lead` : `New lead: ${lead.name}`, { leadId: r.leadId });
  return r;
}

export async function recentEvents(orgId: string, connectionId: string, limit = 15) {
  return db
    .select()
    .from(schema.leadConnectionEvents)
    .where(and(eq(schema.leadConnectionEvents.orgId, orgId), eq(schema.leadConnectionEvents.connectionId, connectionId)))
    .orderBy(desc(schema.leadConnectionEvents.createdAt))
    .limit(limit);
}
