import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { inTeam } from "@/server/team";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { nowMs, TASK_TYPE_LABELS, TASK_TYPE_STYLES } from "@/lib/labels";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Calendar" };

const DUBAI = 4 * 3_600_000;
const DAY = 86_400_000;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Dubai calendar day key (YYYY-MM-DD) for a moment in time. */
function dayKey(d: Date | number) {
  return new Date((typeof d === "number" ? d : d.getTime()) + DUBAI).toISOString().slice(0, 10);
}

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const session = await requireUser();
  const sp = await searchParams;
  const manager = canManage(session.user.role);
  const team = manager && sp.scope === "team";
  const now = nowMs();

  const todayKey = dayKey(now);
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : todayKey.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  // Month boundaries in Dubai time, expressed in UTC.
  const monthStart = Date.UTC(y, m - 1, 1) - DUBAI;
  const monthEnd = Date.UTC(y, m, 1) - DUBAI;
  // Grid starts on the Monday on or before the 1st.
  const firstWeekday = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const gridStart = monthStart - firstWeekday * DAY;
  const weeks = Math.ceil((firstWeekday + (monthEnd - monthStart) / DAY) / 7);

  const owner = team ? inTeam(session, schema.tasks.assignedToId) : eq(schema.tasks.assignedToId, session.user.id);
  const rows = await db
    .select({ task: schema.tasks, leadName: schema.leads.name, agentName: schema.users.name })
    .from(schema.tasks)
    .leftJoin(schema.leads, eq(schema.leads.id, schema.tasks.leadId))
    .leftJoin(schema.users, eq(schema.users.id, schema.tasks.assignedToId))
    .where(
      and(
        eq(schema.tasks.orgId, session.org.id),
        owner,
        gte(schema.tasks.dueAt, new Date(gridStart)),
        lt(schema.tasks.dueAt, new Date(gridStart + weeks * 7 * DAY)),
      ),
    )
    .orderBy(asc(schema.tasks.dueAt));

  const byDay = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = dayKey(r.task.dueAt);
    byDay.set(k, [...(byDay.get(k) ?? []), r]);
  }
  const monthRows = rows.filter((r) => r.task.dueAt.getTime() >= monthStart && r.task.dueAt.getTime() < monthEnd);
  const count = (t: schema.TaskType) => monthRows.filter((r) => r.task.type === t && !r.task.done).length;

  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  const title = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const q = (extra: Record<string, string>) => ({ query: { ...(team ? { scope: "team" } : {}), ...extra } });

  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle="Site visits, meetings and call-backs by day"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/tasks" className="btn-secondary">List view</Link>
            {manager && (
              <div className="flex rounded-lg border border-line bg-white p-1 text-sm">
                <Link href={{ query: { month } }} className={`rounded-md px-3 py-1 ${!team ? "bg-ink text-white" : ""}`}>Mine</Link>
                <Link href={{ query: { month, scope: "team" } }} className={`rounded-md px-3 py-1 ${team ? "bg-ink text-white" : ""}`}>Team</Link>
              </div>
            )}
          </div>
        }
      />

      <div className="mb-4 grid grid-cols-3 gap-3">
        {(["site_visit", "meeting", "callback"] as const).map((t) => (
          <div key={t} className="card p-4">
            <p className="text-xs text-slate-500">{TASK_TYPE_LABELS[t]}s this month</p>
            <p className="mt-1 font-display text-2xl font-bold">{count(t)}</p>
          </div>
        ))}
      </div>

      <section className="card overflow-hidden">
        <header className="flex items-center justify-between border-b border-line px-4 py-3">
          <Link href={q({ month: prev })} className="btn-secondary h-8 px-3" aria-label="Previous month">←</Link>
          <div className="text-center">
            <h2 className="font-bold">{title}</h2>
            {month !== todayKey.slice(0, 7) && (
              <Link href={q({})} className="text-xs text-brand hover:underline">Back to today</Link>
            )}
          </div>
          <Link href={q({ month: next })} className="btn-secondary h-8 px-3" aria-label="Next month">→</Link>
        </header>
        <div className="grid grid-cols-7 border-b border-line bg-canvas text-center text-[11px] font-medium uppercase tracking-wide text-slate-500">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-2">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: weeks * 7 }, (_, i) => {
            const t = gridStart + i * DAY;
            const k = dayKey(t);
            const inMonth = t >= monthStart && t < monthEnd;
            const items = byDay.get(k) ?? [];
            const isToday = k === todayKey;
            return (
              <div key={k} className={`min-h-24 border-b border-r border-line p-1.5 md:min-h-32 ${inMonth ? "bg-white" : "bg-canvas/60"} ${i % 7 === 6 ? "border-r-0" : ""}`}>
                <p className={`mb-1 inline-grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs ${isToday ? "bg-brand font-semibold text-white" : inMonth ? "text-ink" : "text-slate-400"}`}>
                  {Number(k.slice(8))}
                </p>
                <ul className="space-y-1">
                  {items.slice(0, 3).map(({ task, leadName, agentName }) => (
                    <li key={task.id}>
                      <Link
                        href={task.leadId ? `/leads/${task.leadId}` : "/tasks"}
                        title={`${task.title}${agentName ? ` · ${agentName}` : ""}`}
                        className={`block truncate rounded px-1.5 py-0.5 text-[11px] ${TASK_TYPE_STYLES[task.type]} ${task.done ? "line-through opacity-50" : ""}`}
                      >
                        <span className="hidden md:inline">
                          {new Date(task.dueAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" })}{" "}
                        </span>
                        {leadName ?? task.title}
                      </Link>
                    </li>
                  ))}
                  {items.length > 3 && <li className="px-1 text-[11px] text-slate-500">+{items.length - 3} more</li>}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
      <p className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500">
        {(["site_visit", "meeting", "callback", "call", "follow_up"] as const).map((t) => (
          <span key={t} className={`rounded px-2 py-0.5 ${TASK_TYPE_STYLES[t]}`}>{TASK_TYPE_LABELS[t]}</span>
        ))}
      </p>
    </>
  );
}
