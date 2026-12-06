import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { decryptSecret } from "../ai/crypto";
import { normalizePhone } from "../leads/core";

export type MetaKind = "facebook_page" | "whatsapp";

/** The connected row for an org and kind, newest first. */
export async function getMetaConnection(orgId: string, kind: MetaKind, status?: "pending" | "connected" | "failed") {
  const [row] = await db
    .select()
    .from(schema.metaConnections)
    .where(
      and(
        eq(schema.metaConnections.orgId, orgId),
        eq(schema.metaConnections.kind, kind),
        status ? eq(schema.metaConnections.status, status) : undefined,
      ),
    )
    .orderBy(desc(schema.metaConnections.updatedAt))
    .limit(1);
  return row ?? null;
}

export async function getMetaConnectionByExternal(orgId: string, kind: MetaKind, externalId: string) {
  const [row] = await db
    .select()
    .from(schema.metaConnections)
    .where(
      and(
        eq(schema.metaConnections.orgId, orgId),
        eq(schema.metaConnections.kind, kind),
        eq(schema.metaConnections.externalId, externalId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export function decryptMetaToken(c: schema.MetaConnection): string {
  return decryptSecret(c.encryptedToken);
}

/** Record what arrived on a connection and bump its counters. Keep the last 100 events per connection. */
export async function logMetaEvent(
  connectionId: string | null,
  orgId: string,
  outcome: string,
  summary: string,
  opts: { leadId?: string | null; detail?: string | null } = {},
) {
  await db.insert(schema.metaConnectionEvents).values({
    connectionId,
    orgId,
    outcome,
    summary: summary.slice(0, 300),
    leadId: opts.leadId ?? null,
    detail: opts.detail?.slice(0, 2000) ?? null,
  });
  if (connectionId) {
    await db
      .update(schema.metaConnections)
      .set({ eventCount: sql`${schema.metaConnections.eventCount} + 1`, lastEventAt: new Date() })
      .where(eq(schema.metaConnections.id, connectionId));
    await db.execute(sql`delete from meta_connection_events where connection_id = ${connectionId} and id not in (select id from meta_connection_events where connection_id = ${connectionId} order by created_at desc limit 100)`);
  }
}

/** The most recent open lead for a phone number in this org, if any. */
export async function findOpenLeadByPhone(orgId: string, phone: string | null) {
  const normalized = normalizePhone(phone);
  if (!normalized) return null;
  const [lead] = await db
    .select()
    .from(schema.leads)
    .where(and(eq(schema.leads.orgId, orgId), eq(schema.leads.phone, normalized)))
    .orderBy(desc(schema.leads.createdAt))
    .limit(1);
  if (!lead || lead.status === "won" || lead.status === "lost") return null;
  return lead;
}

/** Recent events for an org, newest first, for the connection screens. */
export async function recentMetaEvents(orgId: string, limit = 10) {
  return db
    .select()
    .from(schema.metaConnectionEvents)
    .where(eq(schema.metaConnectionEvents.orgId, orgId))
    .orderBy(desc(schema.metaConnectionEvents.createdAt))
    .limit(limit);
}
