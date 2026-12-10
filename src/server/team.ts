import "server-only";
import { and, asc, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { db, schema } from "./db";
import { visibleTeam, type Level } from "@/lib/team";

/** Someone signed in, and whose work they may see (null = the whole company). */
export type Session = { user: schema.User; org: schema.Organization; team: string[] | null };

/** Before migration 0018 has run there is no hierarchy yet. */
async function orNone<T>(q: PromiseLike<T[]>): Promise<T[] | null> {
  try {
    return await q;
  } catch (e) {
    if ((e as { cause?: { code?: string } }).cause?.code === "42P01") return null;
    throw e;
  }
}

/** Whose work this person may see. Owners and agents need no lookup. */
export async function teamOf(user: Pick<schema.User, "id" | "role" | "orgId">): Promise<string[] | null> {
  if (user.role !== "manager") return visibleTeam(user, []);
  const M = schema.teamMembers;
  const links = await orNone(db.select({ id: M.userId, managerId: M.managerId }).from(M).where(eq(M.orgId, user.orgId)));
  return visibleTeam(user, links ?? []);
}

/** Row filter: this column must be someone the signed-in person may see. */
export function inTeam(s: Pick<Session, "team">, column: PgColumn): SQL | undefined {
  return s.team ? inArray(column, s.team) : undefined;
}

export const canSee = (s: Pick<Session, "team">, userId: string) => !s.team || s.team.includes(userId);

export type Person = { id: string; name: string; role: schema.User["role"]; level: Level; department: string | null; managerId: string | null };

/** Everyone active in the company with their place in it. `ready` is false until migration 0018 has run. */
export async function loadPeople(orgId: string): Promise<{ people: Person[]; ready: boolean }> {
  const U = schema.users;
  const M = schema.teamMembers;
  const [users, rows] = await Promise.all([
    db.select({ id: U.id, name: U.name, role: U.role }).from(U).where(and(eq(U.orgId, orgId), eq(U.isActive, true))).orderBy(asc(U.name)),
    orNone(db.select().from(M).where(eq(M.orgId, orgId))),
  ]);
  const ids = new Set(users.map((u) => u.id));
  const place = new Map((rows ?? []).map((r) => [r.userId, r]));
  return {
    ready: rows !== null,
    people: users.map((u) => {
      const p = place.get(u.id);
      // The role decides what someone may do; the level says more precisely what they are.
      const level: Level = u.role === "owner" ? "owner" : u.role === "manager" ? (p?.level === "head" ? "head" : "manager") : p?.level === "support" ? "support" : "agent";
      return { ...u, level, department: p?.department ?? null, managerId: p?.managerId && ids.has(p.managerId) ? p.managerId : null };
    }),
  };
}

export type Progress = {
  leads: number; contacted: number; open: number; calls: number; messages: number; visits: number;
  won: number; commission: number; overdue: number; tasksDone: number; lastActive: Date | null;
};
export const NO_PROGRESS: Progress = { leads: 0, contacted: 0, open: 0, calls: 0, messages: 0, visits: 0, won: 0, commission: 0, overdue: 0, tasksDone: 0, lastActive: null };

/** What each person did between two moments. Leads, open leads and overdue tasks are theirs now. */
export async function loadProgress(orgId: string, ids: string[], from: Date, to: Date): Promise<Map<string, Progress>> {
  const out = new Map<string, Progress>(ids.map((id) => [id, { ...NO_PROGRESS }]));
  if (!ids.length) return out;
  const { leads: L, activities: A, tasks: T, deals: D } = schema;
  const between = (c: PgColumn) => sql`${c} >= ${from.toISOString()}::timestamptz and ${c} < ${to.toISOString()}::timestamptz`;
  const n = (where: SQL) => sql<number>`count(*) filter (where ${where})`.mapWith(Number);
  const [leads, acts, won, tasks, deals] = await Promise.all([
    db
      .select({ id: L.assignedToId, leads: n(between(L.createdAt)), contacted: n(sql`${between(L.createdAt)} and ${L.firstResponseAt} is not null`), open: n(sql`${L.status} not in ('won','lost')`) })
      .from(L).where(and(eq(L.orgId, orgId), inArray(L.assignedToId, ids))).groupBy(L.assignedToId),
    db
      .select({
        id: A.userId,
        calls: n(sql`${A.type} = 'call' and ${between(A.createdAt)}`),
        messages: n(sql`${A.type} in ('whatsapp','email') and ${between(A.createdAt)}`),
        visits: n(sql`${A.type} = 'viewing' and ${between(A.createdAt)}`),
        last: sql<string | null>`max(${A.createdAt})`,
      })
      .from(A).where(and(eq(A.orgId, orgId), inArray(A.userId, ids))).groupBy(A.userId),
    // A deal counts for whoever owns the lead that moved to Closed.
    db
      .select({ id: L.assignedToId, won: sql<number>`count(distinct ${L.id})`.mapWith(Number) })
      .from(A).innerJoin(L, eq(L.id, A.leadId))
      .where(and(eq(A.orgId, orgId), inArray(L.assignedToId, ids), eq(A.type, "status_change"), sql`${A.meta}->>'to' = 'won'`, between(A.createdAt)))
      .groupBy(L.assignedToId),
    db
      .select({ id: T.assignedToId, overdue: n(sql`not ${T.done} and ${T.dueAt} < now()`), tasksDone: n(sql`${T.done} and ${between(T.completedAt)}`) })
      .from(T).where(and(eq(T.orgId, orgId), inArray(T.assignedToId, ids))).groupBy(T.assignedToId),
    db
      .select({ id: D.agentId, commission: sql<number>`coalesce(sum(${D.commission}), 0)`.mapWith(Number) })
      .from(D).where(and(eq(D.orgId, orgId), inArray(D.agentId, ids), sql`${D.stage} <> 'cancelled'`, between(D.bookedAt))).groupBy(D.agentId),
  ]);
  for (const { id, ...r } of leads) Object.assign(out.get(id!)!, r);
  for (const { id, last, ...r } of acts) Object.assign(out.get(id!)!, r, { lastActive: last ? new Date(last) : null });
  for (const { id, ...r } of won) Object.assign(out.get(id!)!, r);
  for (const { id, ...r } of tasks) Object.assign(out.get(id!)!, r);
  for (const { id, ...r } of deals) Object.assign(out.get(id!)!, r);
  return out;
}

export function addUp(rows: Progress[]): Progress {
  const t = { ...NO_PROGRESS };
  for (const r of rows) {
    for (const k of ["leads", "contacted", "open", "calls", "messages", "visits", "won", "commission", "overdue", "tasksDone"] as const) t[k] += r[k];
    if (r.lastActive && (!t.lastActive || r.lastActive > t.lastActive)) t.lastActive = r.lastActive;
  }
  return t;
}
