import "server-only";
import { and, desc, eq, gte, lt, sql, type SQL } from "drizzle-orm";
import { db, schema } from "./db";
import { leadScope } from "./leads/access";

type Session = { user: schema.User; org: schema.Organization };
export type ReportFilters = { from: Date; to: Date; agentId: string | null; source: schema.LeadSource | null };

const DUBAI = 4 * 3_600_000;
const DAY = 86_400_000;

/** Read ?from=YYYY-MM-DD&to=…&agent=…&source=… with sensible defaults (last 30 days). */
export function parseReportFilters(sp: Record<string, string | string[] | undefined>, now: number, canPickAgent: boolean): ReportFilters & { fromKey: string; toKey: string } {
  const today = new Date(now + DUBAI).toISOString().slice(0, 10);
  const valid = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const fromKey = valid(sp.from) ? (sp.from as string) : new Date(now + DUBAI - 29 * DAY).toISOString().slice(0, 10);
  const toKey = valid(sp.to) ? (sp.to as string) : today;
  const agentId = canPickAgent && typeof sp.agent === "string" && /^[0-9a-f-]{36}$/i.test(sp.agent) ? sp.agent : null;
  const source = typeof sp.source === "string" && (schema.leadSourceEnum.enumValues as readonly string[]).includes(sp.source) ? (sp.source as schema.LeadSource) : null;
  return {
    fromKey,
    toKey,
    from: new Date(Date.parse(`${fromKey}T00:00:00Z`) - DUBAI),
    to: new Date(Date.parse(`${toKey}T00:00:00Z`) - DUBAI + DAY),
    agentId,
    source,
  };
}

function leadWhere(session: Session, f: ReportFilters): SQL {
  const L = schema.leads;
  return and(
    leadScope(session),
    gte(L.createdAt, f.from),
    lt(L.createdAt, f.to),
    f.agentId ? eq(L.assignedToId, f.agentId) : undefined,
    f.source ? eq(L.source, f.source) : undefined,
  ) as SQL;
}

export async function loadReport(session: Session, f: ReportFilters) {
  const L = schema.leads;
  const A = schema.activities;
  const where = leadWhere(session, f);
  const called = sql<number>`count(*) filter (where ${L.firstResponseAt} is not null)`.mapWith(Number);
  const closed = sql<number>`count(*) filter (where ${L.status} = 'won')`.mapWith(Number);
  const lost = sql<number>`count(*) filter (where ${L.status} = 'lost')`.mapWith(Number);
  const visited = sql<number>`count(*) filter (where ${L.status} in ('viewing','negotiation','won'))`.mapWith(Number);
  const avgResp = sql<number | null>`avg(extract(epoch from (${L.firstResponseAt} - ${L.createdAt})))`.mapWith((v) => (v == null ? null : Number(v)));

  const activityWhere = and(
    eq(A.orgId, session.org.id),
    gte(A.createdAt, f.from),
    lt(A.createdAt, f.to),
    f.agentId ? eq(A.userId, f.agentId) : session.user.role === "agent" ? eq(A.userId, session.user.id) : undefined,
  );

  const [[totals], byAgent, bySource, byStatus, byLost, activityByUser] = await Promise.all([
    db.select({ leads: sql<number>`count(*)`.mapWith(Number), called, closed, lost, visited, avgResp }).from(L).where(where),
    db
      .select({ agentId: L.assignedToId, name: schema.users.name, leads: sql<number>`count(*)`.mapWith(Number), called, closed, lost, visited, avgResp })
      .from(L)
      .leftJoin(schema.users, eq(schema.users.id, L.assignedToId))
      .where(where)
      .groupBy(L.assignedToId, schema.users.name)
      .orderBy(desc(closed), desc(sql`count(*)`)),
    db.select({ source: L.source, leads: sql<number>`count(*)`.mapWith(Number), called, closed, lost, visited }).from(L).where(where).groupBy(L.source).orderBy(desc(sql`count(*)`)),
    db.select({ status: L.status, n: sql<number>`count(*)`.mapWith(Number) }).from(L).where(where).groupBy(L.status),
    db.select({ reason: L.lostReason, n: sql<number>`count(*)`.mapWith(Number) }).from(L).where(and(where, eq(L.status, "lost"))).groupBy(L.lostReason).orderBy(desc(sql`count(*)`)),
    db
      .select({
        userId: A.userId,
        calls: sql<number>`count(*) filter (where ${A.type} in ('call','whatsapp','email'))`.mapWith(Number),
        visits: sql<number>`count(*) filter (where ${A.type} = 'viewing')`.mapWith(Number),
      })
      .from(A)
      .where(activityWhere)
      .groupBy(A.userId),
  ]);

  const act = new Map(activityByUser.map((a) => [a.userId, a]));
  return {
    totals: { ...totals, calls: activityByUser.reduce((s, a) => s + a.calls, 0), siteVisits: activityByUser.reduce((s, a) => s + a.visits, 0) },
    byAgent: byAgent.map((r) => ({ ...r, calls: act.get(r.agentId)?.calls ?? 0, siteVisits: act.get(r.agentId)?.visits ?? 0 })),
    bySource,
    byStatus,
    byLost,
  };
}

/** Rows for the CSV export (same filters as the report). */
export async function exportLeads(session: Session, f: ReportFilters) {
  const L = schema.leads;
  return db
    .select({ lead: L, agent: schema.users.name })
    .from(L)
    .leftJoin(schema.users, eq(schema.users.id, L.assignedToId))
    .where(leadWhere(session, f))
    .orderBy(desc(L.createdAt))
    .limit(20000);
}
