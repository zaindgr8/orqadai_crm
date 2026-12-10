import "server-only";
import { and, asc, count, desc, eq, gte, isNull, lt, lte, notInArray, sql, type SQL } from "drizzle-orm";
import { db, schema } from "./db";
import { canManage } from "./auth";
import { leadScope } from "./leads/access";
import { dealScope } from "./deals";
import { inTeam, type Session } from "./team";


export const RANGES = {
  today: { label: "Today", days: 1 },
  "7d": { label: "7 days", days: 7 },
  "30d": { label: "30 days", days: 30 },
  "90d": { label: "90 days", days: 90 },
} as const;
export type RangeKey = keyof typeof RANGES;

const DAY = 86_400_000;
const DUBAI_OFFSET = 4 * 3_600_000; // UTC+4, no daylight saving

/** Start of the current day in Dubai, as a UTC Date. */
export function startOfDubaiDay(now: number) {
  return new Date(Math.floor((now + DUBAI_OFFSET) / DAY) * DAY - DUBAI_OFFSET);
}

function dubaiDayKey(ms: number) {
  return new Date(ms + DUBAI_OFFSET).toISOString().slice(0, 10);
}

export async function loadDashboard(session: Session, opts: { range: RangeKey; agentId: string | null; now: number }) {
  const manager = canManage(session.user.role);
  const { days } = RANGES[opts.range];
  const today = startOfDubaiDay(opts.now);
  const start = new Date(today.getTime() - (days - 1) * DAY);
  const prevStart = new Date(start.getTime() - days * DAY);
  const endOfToday = new Date(today.getTime() + DAY);
  const now = new Date(opts.now);
  const ts = (d: Date) => sql`${d.toISOString()}::timestamptz`;

  // Who we're looking at: agents always see themselves; managers can narrow to one agent.
  const agentFilter = manager && opts.agentId ? eq(schema.leads.assignedToId, opts.agentId) : undefined;
  const scope = and(leadScope(session), agentFilter) as SQL;
  const taskOwner = manager ? opts.agentId : session.user.id;
  const taskScope = and(
    eq(schema.tasks.orgId, session.org.id),
    inTeam(session, schema.tasks.assignedToId),
    taskOwner ? eq(schema.tasks.assignedToId, taskOwner) : undefined,
  );

  const L = schema.leads;
  const D = schema.deals;
  const A = schema.activities;
  const dScope = and(dealScope(session), manager && opts.agentId ? eq(D.agentId, opts.agentId) : undefined) as SQL;
  // Dubai calendar quarter start, for the revenue card.
  const dubaiNow = new Date(opts.now + DUBAI_OFFSET);
  const quarterStart = new Date(Date.UTC(dubaiNow.getUTCFullYear(), Math.floor(dubaiNow.getUTCMonth() / 3) * 3, 1) - DUBAI_OFFSET);
  const live = sql`${D.stage} <> 'cancelled'`;
  const commSince = (d: Date) => sql<number>`coalesce(sum(${D.commission}) filter (where ${live} and ${D.bookedAt} >= ${ts(d)}), 0)`.mapWith(Number);
  // Calls logged by agents in range, with talk time from the call meta.
  const callScope = and(
    eq(A.orgId, session.org.id),
    eq(A.type, "call"),
    gte(A.createdAt, start),
    inTeam(session, A.userId),
    manager && opts.agentId ? eq(A.userId, opts.agentId) : undefined,
  );
  const durationSql = sql`coalesce((${A.meta}->>'durationSec')::int, 0)`;
  const responseSecs = sql`extract(epoch from (${L.firstResponseAt} - ${L.createdAt}))`;

  const periodStats = (from: Date, to: Date) =>
    db
      .select({
        total: count(),
        won: sql<number>`count(*) filter (where ${L.status} = 'won')`.mapWith(Number),
        lost: sql<number>`count(*) filter (where ${L.status} = 'lost')`.mapWith(Number),
        contacted: sql<number>`count(*) filter (where ${L.firstResponseAt} is not null)`.mapWith(Number),
        within15: sql<number>`count(*) filter (where ${responseSecs} <= 900)`.mapWith(Number),
        avgResponse: sql<number | null>`avg(${responseSecs})`.mapWith((v) => (v == null ? null : Number(v))),
        pipelineValue: sql<number>`coalesce(sum(coalesce(${L.budgetMax}, ${L.budgetMin})) filter (where ${L.status} not in ('won','lost')), 0)`.mapWith(Number),
      })
      .from(L)
      .where(and(scope, gte(L.createdAt, from), lt(L.createdAt, to)));

  const trendDays = Math.max(days, 14);
  const trendStart = new Date(today.getTime() - (trendDays - 1) * DAY);

  const [
    [cur],
    [prev],
    byStatus,
    bySource,
    trendRows,
    [snapshot],
    [taskSnapshot],
    agenda,
    recent,
    hotLeads,
    team,
    [setup],
    [visits],
    [nextLead],
    [revenue],
    [revenuePrev],
    talk,
  ] = await Promise.all([
    periodStats(start, endOfToday),
    periodStats(prevStart, start),
    db.select({ status: L.status, n: count() }).from(L).where(and(scope, gte(L.createdAt, start))).groupBy(L.status),
    db
      .select({
        source: L.source,
        total: count(),
        contacted: sql<number>`count(*) filter (where ${L.firstResponseAt} is not null)`.mapWith(Number),
        won: sql<number>`count(*) filter (where ${L.status} = 'won')`.mapWith(Number),
      })
      .from(L)
      .where(and(scope, gte(L.createdAt, start)))
      .groupBy(L.source)
      .orderBy(desc(count())),
    db
      .select({
        day: sql<string>`to_char(${L.createdAt} at time zone 'Asia/Dubai', 'YYYY-MM-DD')`,
        n: count(),
      })
      .from(L)
      .where(and(scope, gte(L.createdAt, trendStart)))
      .groupBy(sql`1`),
    db
      .select({
        open: sql<number>`count(*) filter (where ${L.status} not in ('won','lost'))`.mapWith(Number),
        untouched: sql<number>`count(*) filter (where ${L.status} = 'new' and ${L.firstResponseAt} is null)`.mapWith(Number),
        stale: sql<number>`count(*) filter (where ${L.status} not in ('won','lost') and coalesce(${L.lastActivityAt}, ${L.createdAt}) < ${ts(new Date(opts.now - 3 * DAY))})`.mapWith(Number),
        unassigned: sql<number>`count(*) filter (where ${L.assignedToId} is null and ${L.status} not in ('won','lost'))`.mapWith(Number),
      })
      .from(L)
      .where(scope),
    db
      .select({
        overdue: sql<number>`count(*) filter (where ${schema.tasks.dueAt} < ${ts(now)})`.mapWith(Number),
        dueToday: sql<number>`count(*) filter (where ${schema.tasks.dueAt} >= ${ts(now)} and ${schema.tasks.dueAt} < ${ts(endOfToday)})`.mapWith(Number),
        siteVisits: sql<number>`count(*) filter (where ${schema.tasks.type} = 'site_visit' and ${schema.tasks.dueAt} >= ${ts(now)} and ${schema.tasks.dueAt} < ${ts(new Date(opts.now + 7 * DAY))})`.mapWith(Number),
        meetings: sql<number>`count(*) filter (where ${schema.tasks.type} = 'meeting' and ${schema.tasks.dueAt} >= ${ts(now)} and ${schema.tasks.dueAt} < ${ts(new Date(opts.now + 7 * DAY))})`.mapWith(Number),
        callbacks: sql<number>`count(*) filter (where ${schema.tasks.type} in ('callback','call') and ${schema.tasks.dueAt} >= ${ts(now)} and ${schema.tasks.dueAt} < ${ts(new Date(opts.now + 7 * DAY))})`.mapWith(Number),
      })
      .from(schema.tasks)
      .where(and(taskScope, eq(schema.tasks.done, false))),
    db
      .select({
        id: schema.tasks.id,
        title: schema.tasks.title,
        dueAt: schema.tasks.dueAt,
        priority: schema.tasks.priority,
        leadId: schema.tasks.leadId,
        leadName: L.name,
      })
      .from(schema.tasks)
      .leftJoin(L, eq(L.id, schema.tasks.leadId))
      .where(and(taskScope, eq(schema.tasks.done, false), lte(schema.tasks.dueAt, endOfToday)))
      .orderBy(asc(schema.tasks.dueAt))
      .limit(6),
    db
      .select({
        id: schema.activities.id,
        type: schema.activities.type,
        body: schema.activities.body,
        meta: schema.activities.meta,
        createdAt: schema.activities.createdAt,
        leadId: L.id,
        leadName: L.name,
        userName: schema.users.name,
      })
      .from(schema.activities)
      .innerJoin(L, eq(L.id, schema.activities.leadId))
      .leftJoin(schema.users, eq(schema.users.id, schema.activities.userId))
      .where(scope)
      .orderBy(desc(schema.activities.createdAt))
      .limit(8),
    db
      .select()
      .from(L)
      .where(and(scope, notInArray(L.status, ["won", "lost"])))
      .orderBy(desc(L.score), asc(L.createdAt))
      .limit(5),
    manager
      ? db
          .select({
            id: schema.users.id,
            name: schema.users.name,
            role: schema.users.role,
            leads: count(L.id),
            contacted: sql<number>`count(${L.id}) filter (where ${L.firstResponseAt} is not null)`.mapWith(Number),
            won: sql<number>`count(${L.id}) filter (where ${L.status} = 'won')`.mapWith(Number),
            avgResponse: sql<number | null>`avg(${responseSecs})`.mapWith((v) => (v == null ? null : Number(v))),
            visits: sql<number>`(select count(*) from ${schema.activities} a where a.user_id = users.id and a.type = 'viewing' and a.created_at >= ${ts(start)})`.mapWith(Number),
            pending: sql<number>`(select count(*) from ${schema.tasks} t where t.assigned_to_id = users.id and t.done = false)`.mapWith(Number),
            revenue: sql<number>`(select coalesce(sum(dl.commission), 0) from ${schema.deals} dl where dl.agent_id = users.id and dl.stage <> 'cancelled' and dl.booked_at >= ${ts(start)})`.mapWith(Number),
          })
          .from(schema.users)
          .leftJoin(L, and(eq(L.assignedToId, schema.users.id), gte(L.createdAt, start)))
          .where(and(eq(schema.users.orgId, session.org.id), eq(schema.users.isActive, true), inTeam(session, schema.users.id)))
          .groupBy(schema.users.id)
          .orderBy(desc(sql`10`), desc(sql`count(${L.id}) filter (where ${L.status} = 'won')`), desc(count(L.id)))
      : Promise.resolve([]),
    db
      .select({
        teamSize: sql<number>`(select count(*) from ${schema.users} where ${schema.users.orgId} = ${session.org.id})`.mapWith(Number),
        anyLead: sql<boolean>`exists(select 1 from ${L} where ${L.orgId} = ${session.org.id})`,
        apiLead: sql<boolean>`exists(select 1 from ${schema.activities} where ${schema.activities.orgId} = ${session.org.id} and ${schema.activities.type} = 'created' and ${isNull(schema.activities.userId)})`,
        contactLogged: sql<boolean>`exists(select 1 from ${schema.activities} where ${schema.activities.orgId} = ${session.org.id} and ${schema.activities.type} in ('call','whatsapp','email','viewing'))`,
      })
      .from(sql`(select 1) as one`),
    db
      .select({ n: count() })
      .from(schema.activities)
      .innerJoin(L, eq(L.id, schema.activities.leadId))
      .where(and(scope, eq(schema.activities.type, "viewing"), gte(schema.activities.createdAt, start))),
    // "Your next move": the best lead nobody has called yet.
    db
      .select()
      .from(L)
      .where(and(scope, eq(L.status, "new"), isNull(L.firstResponseAt)))
      .orderBy(desc(L.score), asc(L.createdAt))
      .limit(1),
    db
      .select({
        today: commSince(today),
        d7: commSince(new Date(today.getTime() - 6 * DAY)),
        d30: commSince(new Date(today.getTime() - 29 * DAY)),
        quarter: commSince(quarterStart),
        total: sql<number>`coalesce(sum(${D.commission}) filter (where ${live}), 0)`.mapWith(Number),
        inRange: commSince(start),
        volumeInRange: sql<number>`coalesce(sum(${D.dealValue}) filter (where ${live} and ${D.bookedAt} >= ${ts(start)}), 0)`.mapWith(Number),
        dealsInRange: sql<number>`count(*) filter (where ${live} and ${D.bookedAt} >= ${ts(start)})`.mapWith(Number),
        booked: sql<number>`count(*) filter (where ${D.stage} = 'booked')`.mapWith(Number),
        bookedAmt: sql<number>`coalesce(sum(${D.commission}) filter (where ${D.stage} = 'booked'), 0)`.mapWith(Number),
        invoiced: sql<number>`count(*) filter (where ${D.stage} = 'invoiced')`.mapWith(Number),
        invoicedAmt: sql<number>`coalesce(sum(${D.commission}) filter (where ${D.stage} = 'invoiced'), 0)`.mapWith(Number),
        collected: sql<number>`count(*) filter (where ${D.stage} = 'collected')`.mapWith(Number),
        collectedAmt: sql<number>`coalesce(sum(${D.commission}) filter (where ${D.stage} = 'collected'), 0)`.mapWith(Number),
        rangeInvoiced: sql<number>`count(*) filter (where ${D.stage} in ('invoiced','collected') and ${D.bookedAt} >= ${ts(start)})`.mapWith(Number),
        rangeCollected: sql<number>`count(*) filter (where ${D.stage} = 'collected' and ${D.bookedAt} >= ${ts(start)})`.mapWith(Number),
      })
      .from(D)
      .where(dScope),
    db
      .select({ amount: sql<number>`coalesce(sum(${D.commission}), 0)`.mapWith(Number) })
      .from(D)
      .where(and(dScope, live, gte(D.bookedAt, prevStart), lt(D.bookedAt, start))),
    db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        calls: count(A.id),
        connected: sql<number>`count(*) filter (where coalesce(${A.meta}->>'outcome', 'connected') = 'connected')`.mapWith(Number),
        incoming: sql<number>`count(*) filter (where ${A.meta}->>'direction' = 'incoming')`.mapWith(Number),
        missed: sql<number>`count(*) filter (where ${A.meta}->>'direction' = 'incoming' and ${A.meta}->>'outcome' in ('no_answer','busy'))`.mapWith(Number),
        seconds: sql<number>`coalesce(sum(${durationSql}), 0)`.mapWith(Number),
        longest: sql<number>`coalesce(max(${durationSql}), 0)`.mapWith(Number),
      })
      .from(A)
      .innerJoin(schema.users, eq(schema.users.id, A.userId))
      .where(callScope)
      .groupBy(schema.users.id)
      .orderBy(desc(sql`coalesce(sum(${durationSql}), 0)`), desc(count(A.id))),
  ]);

  // Fill every day in the trend window so empty days show as zero.
  const trendMap = new Map(trendRows.map((r) => [r.day, r.n]));
  const trend = Array.from({ length: trendDays }, (_, i) => {
    const ms = trendStart.getTime() + i * DAY;
    const key = dubaiDayKey(ms);
    return { day: key, n: trendMap.get(key) ?? 0, inRange: ms >= start.getTime() };
  });

  return {
    manager,
    start,
    cur,
    prev,
    statusCount: Object.fromEntries(byStatus.map((r) => [r.status, r.n])) as Partial<Record<schema.LeadStatus, number>>,
    bySource,
    trend,
    snapshot,
    taskSnapshot,
    agenda,
    recent,
    hotLeads,
    team,
    setup,
    visits: visits.n,
    nextLead: nextLead ?? null,
    revenue,
    revenuePrev: revenuePrev.amount,
    talk,
  };
}

export type DashboardData = Awaited<ReturnType<typeof loadDashboard>>;
