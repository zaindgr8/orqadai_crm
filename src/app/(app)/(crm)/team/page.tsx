import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { nowMs } from "@/lib/labels";
import { Initials, PageHeader } from "@/components/ui";
import { saveTargetAction } from "@/app/(app)/team-actions";

export const metadata: Metadata = { title: "Team" };

const DUBAI = 4 * 3_600_000;

export default async function TeamPage({ searchParams }: PageProps<"/team">) {
  const session = await requireUser();
  const sp = await searchParams;
  const manager = canManage(session.user.role);
  const now = nowMs();
  const today = new Date(now + DUBAI).toISOString().slice(0, 10);
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1) - DUBAI);
  const to = new Date(Date.UTC(y, m, 1) - DUBAI);
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  const title = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

  const A = schema.activities;
  const people = await db
    .select({ id: schema.users.id, name: schema.users.name, role: schema.users.role })
    .from(schema.users)
    .where(and(eq(schema.users.orgId, session.org.id), eq(schema.users.isActive, true), manager ? undefined : eq(schema.users.id, session.user.id)))
    .orderBy(asc(schema.users.name));

  const [targets, acts, deals, att, todayAtt] = await Promise.all([
    db.select().from(schema.targets).where(and(eq(schema.targets.orgId, session.org.id), eq(schema.targets.month, month))),
    db
      .select({
        userId: A.userId,
        calls: sql<number>`count(*) filter (where ${A.type} in ('call','whatsapp','email'))`.mapWith(Number),
        visits: sql<number>`count(*) filter (where ${A.type} = 'viewing')`.mapWith(Number),
      })
      .from(A)
      .where(and(eq(A.orgId, session.org.id), gte(A.createdAt, from), lt(A.createdAt, to)))
      .groupBy(A.userId),
    // A deal counts for the agent who owns the lead when it moved to Closed this month.
    db
      .select({ userId: schema.leads.assignedToId, n: sql<number>`count(distinct ${schema.leads.id})`.mapWith(Number) })
      .from(A)
      .innerJoin(schema.leads, eq(schema.leads.id, A.leadId))
      .where(and(eq(A.orgId, session.org.id), eq(A.type, "status_change"), sql`${A.meta}->>'to' = 'won'`, gte(A.createdAt, from), lt(A.createdAt, to)))
      .groupBy(schema.leads.assignedToId),
    db
      .select({ userId: schema.attendance.userId, days: sql<number>`count(*)`.mapWith(Number) })
      .from(schema.attendance)
      .where(and(eq(schema.attendance.orgId, session.org.id), gte(schema.attendance.workDate, `${month}-01`), lt(schema.attendance.workDate, `${next}-01`)))
      .groupBy(schema.attendance.userId),
    db.select().from(schema.attendance).where(and(eq(schema.attendance.orgId, session.org.id), eq(schema.attendance.workDate, today))),
  ]);

  const t = (uid: string) => targets.find((x) => x.userId === uid);
  const a = (uid: string) => acts.find((x) => x.userId === uid);
  const checkedInToday = todayAtt.length;
  const hhmm = (d: Date | null) => (d ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" }) : "—");

  return (
    <>
      <PageHeader
        title="Team"
        subtitle={manager ? "Monthly targets, progress and attendance" : "Your targets and attendance"}
        actions={
          <div className="flex items-center gap-2">
            <Link href={{ query: { month: prev } }} className="btn-secondary h-9 px-3" aria-label="Previous month">←</Link>
            <span className="min-w-32 text-center font-display font-bold">{title}</span>
            <Link href={{ query: { month: next } }} className="btn-secondary h-9 px-3" aria-label="Next month">→</Link>
          </div>
        }
      />

      {manager && (
        <section className="card mb-6 p-5">
          <h2 className="font-bold">Today</h2>
          <p className="mb-4 text-xs text-slate-500">{checkedInToday} of {people.length} checked in</p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {people.map((p) => {
              const r = todayAtt.find((x) => x.userId === p.id);
              return (
                <li key={p.id} className="flex items-center gap-3 rounded-lg border border-line p-3">
                  <Initials name={p.name} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                  {r ? (
                    <span className="text-right text-xs">
                      <span className="block text-brand-dark">In {hhmm(r.checkInAt)}{r.checkOutAt ? ` · out ${hhmm(r.checkOutAt)}` : ""}</span>
                      {r.lat != null && r.lng != null && (
                        <a href={`https://maps.google.com/?q=${r.lat},${r.lng}`} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-brand">Location</a>
                      )}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">Not checked in</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="card p-5">
        <h2 className="font-bold">Targets for {title}</h2>
        <p className="mb-4 text-xs text-slate-500">
          Calls include WhatsApp and email logged on leads. Site visits are visits logged. Deals are leads moved to Closed this month.
          {manager ? " Set or change a target and press Save." : ""}
        </p>
        <div className="space-y-4">
          {people.map((p) => {
            const tg = t(p.id);
            const act = a(p.id);
            const done = { calls: act?.calls ?? 0, siteVisits: act?.visits ?? 0, deals: deals.find((d) => d.userId === p.id)?.n ?? 0 };
            const days = att.find((x) => x.userId === p.id)?.days ?? 0;
            return (
              <div key={p.id} className="rounded-xl border border-line p-4">
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <Initials name={p.name} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{p.name}</p>
                    <p className="text-xs text-slate-500"><span className="capitalize">{p.role}</span> · {days} {days === 1 ? "day" : "days"} checked in this month</p>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Progress label="Calls" done={done.calls} target={tg?.calls ?? 0} />
                  <Progress label="Site visits" done={done.siteVisits} target={tg?.siteVisits ?? 0} />
                  <Progress label="Deals" done={done.deals} target={tg?.deals ?? 0} />
                </div>
                {manager && (
                  <form action={saveTargetAction} className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
                    <input type="hidden" name="userId" value={p.id} />
                    <input type="hidden" name="month" value={month} />
                    {(["calls", "siteVisits", "deals"] as const).map((k) => (
                      <label key={k} className="text-xs text-slate-500">
                        {k === "siteVisits" ? "Site visits" : k === "calls" ? "Calls" : "Deals"} target
                        <input name={k} type="number" min={0} defaultValue={tg?.[k] ?? 0} key={`${k}-${tg?.[k] ?? 0}`} className="input mt-1 h-9 w-28 py-1" />
                      </label>
                    ))}
                    <button className="btn-secondary h-9">Save</button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

function Progress({ label, done, target }: { label: string; done: number; target: number }) {
  const pct = target ? Math.min(100, Math.round((done / target) * 100)) : 0;
  const hit = target > 0 && done >= target;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-xs">
        <span className="text-slate-500">{label}</span>
        <span className="tabular-nums">
          <b className="font-display text-base">{done}</b>
          <span className="text-slate-400"> / {target || "no target"}</span>
        </span>
      </div>
      <div className="h-2 rounded-full bg-canvas">
        <div className={`h-2 rounded-full ${hit ? "bg-mint" : "bg-brand"}`} style={{ width: `${target ? Math.max(3, pct) : 0}%` }} />
      </div>
      {hit && <p className="mt-1 text-[11px] font-medium text-brand-dark">Target reached ✓</p>}
    </div>
  );
}
