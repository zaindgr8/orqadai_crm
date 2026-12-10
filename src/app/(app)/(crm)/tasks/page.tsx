import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { inTeam } from "@/server/team";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { nowMs, PRIORITY_STYLES, TASK_TYPE_LABELS, TASK_TYPE_STYLES, timeAgo } from "@/lib/labels";
import { PageHeader } from "@/components/ui";
import { toggleTaskAction } from "@/app/(app)/actions";

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  const session = await requireUser();
  const sp = await searchParams;
  const showAll = sp.scope === "team" && canManage(session.user.role);

  const scope = showAll
    ? and(eq(schema.tasks.orgId, session.org.id), inTeam(session, schema.tasks.assignedToId))
    : and(eq(schema.tasks.orgId, session.org.id), eq(schema.tasks.assignedToId, session.user.id));

  const rows = await db
    .select({ task: schema.tasks, leadName: schema.leads.name, agentName: schema.users.name })
    .from(schema.tasks)
    .leftJoin(schema.leads, eq(schema.leads.id, schema.tasks.leadId))
    .leftJoin(schema.users, eq(schema.users.id, schema.tasks.assignedToId))
    .where(and(scope, eq(schema.tasks.done, false)))
    .orderBy(asc(schema.tasks.dueAt))
    .limit(300);

  const now = nowMs();
  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);
  const groups = [
    { title: "Overdue", items: rows.filter((r) => r.task.dueAt.getTime() < now), tone: "text-coral-dark" },
    { title: "Today", items: rows.filter((r) => r.task.dueAt.getTime() >= now && r.task.dueAt <= endOfDay), tone: "" },
    { title: "Upcoming", items: rows.filter((r) => r.task.dueAt > endOfDay), tone: "" },
  ];

  return (
    <>
      <PageHeader
        title="Tasks"
        subtitle={`${rows.length} open follow-ups`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/calendar" className="btn-secondary">Calendar view</Link>
            {canManage(session.user.role) && (
              <div className="flex rounded-lg border border-line bg-white p-1 text-sm">
                <Link href="/tasks" className={`rounded-md px-3 py-1 ${!showAll ? "bg-ink text-white" : ""}`}>Mine</Link>
                <Link href="/tasks?scope=team" className={`rounded-md px-3 py-1 ${showAll ? "bg-ink text-white" : ""}`}>Team</Link>
              </div>
            )}
          </div>
        }
      />
      <div className="space-y-6">
        {groups.map((g) => (
          <section key={g.title} className="card p-5">
            <h2 className={`mb-3 font-semibold ${g.tone}`}>
              {g.title} <span className="text-sm font-normal text-slate-400">({g.items.length})</span>
            </h2>
            <ul className="divide-y divide-line">
              {g.items.map(({ task, leadName, agentName }) => (
                <li key={task.id} className="flex items-center gap-3 py-3">
                  <form action={toggleTaskAction.bind(null, task.id)}>
                    <button aria-label="Mark as done" className="h-4 w-4 rounded border border-slate-300 bg-white hover:border-brand" />
                  </form>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{task.title}</p>
                    <p className="text-xs text-slate-500">
                      {task.leadId && leadName ? (
                        <Link href={`/leads/${task.leadId}`} className="hover:text-brand">{leadName}</Link>
                      ) : (
                        "No lead"
                      )}
                      {showAll && agentName ? ` · ${agentName}` : ""} · due {timeAgo(task.dueAt)}
                    </p>
                  </div>
                  <span className={`hidden rounded px-2 py-0.5 text-xs sm:inline ${TASK_TYPE_STYLES[task.type]}`}>{TASK_TYPE_LABELS[task.type]}</span>
                  <span className={`rounded px-2 py-0.5 text-xs ${PRIORITY_STYLES[task.priority]}`}>{task.priority}</span>
                </li>
              ))}
              {g.items.length === 0 && <li className="py-3 text-sm text-slate-500">Nothing here.</li>}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
