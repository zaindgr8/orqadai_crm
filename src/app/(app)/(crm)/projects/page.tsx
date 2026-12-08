import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { formatMoney, PROJECT_STATUS_LABELS } from "@/lib/labels";
import { PageHeader } from "@/components/ui";
import { Icon } from "@/components/icons";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const session = await requireUser();
  const P = schema.projects;
  const rows = await db
    .select({
      project: P,
      total: sql<number>`(select count(*) from units u where u.project_id = projects.id)`.mapWith(Number),
      available: sql<number>`(select count(*) from units u where u.project_id = projects.id and u.status = 'available')`.mapWith(Number),
      sold: sql<number>`(select count(*) from units u where u.project_id = projects.id and u.status = 'sold')`.mapWith(Number),
    })
    .from(P)
    .where(eq(P.orgId, session.org.id))
    .orderBy(desc(P.createdAt));
  const manager = canManage(session.user.role);

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle="Off-plan and ready projects with live unit availability"
        actions={manager ? <Link href="/projects/new" className="btn-primary"><Icon name="plus" /> Add project</Link> : null}
      />
      {rows.length === 0 ? (
        <div className="card grid place-items-center gap-3 p-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-mint-soft text-brand-dark"><Icon name="layers" className="h-6 w-6" /></span>
          <p className="font-display text-lg font-bold">No projects yet</p>
          <p className="max-w-sm text-sm text-slate-500">Add the developer projects you sell, then their units. Agents always see what&apos;s still available.</p>
          {manager && <Link href="/projects/new" className="btn-primary">Add project</Link>}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ project: p, total, available, sold }) => (
            <Link key={p.id} href={`/projects/${p.id}`} className="card group p-5 transition hover:border-brand">
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs text-slate-400">{p.developer ?? "Developer not set"}</span>
                <span className="rounded-full bg-sand px-2 py-0.5 text-xs font-medium">{PROJECT_STATUS_LABELS[p.status]}</span>
              </div>
              <h3 className="mt-2 font-bold group-hover:text-brand">{p.name}</h3>
              <p className="text-sm text-slate-500">{p.area ?? "Area not set"}{p.handover ? ` · Handover ${p.handover}` : ""}</p>
              <p className="mt-3 text-sm">{p.startingPrice ? <>From <b className="font-display text-lg">{formatMoney(p.startingPrice)}</b></> : "Price on request"}{p.paymentPlan ? <span className="text-slate-500"> · {p.paymentPlan}</span> : null}</p>
              <div className="mt-4">
                <div className="flex h-2 overflow-hidden rounded-full bg-canvas">
                  <div className="bg-ink" style={{ width: `${total ? (sold / total) * 100 : 0}%` }} />
                  <div className="bg-amber-300" style={{ width: `${total ? ((total - sold - available) / total) * 100 : 0}%` }} />
                </div>
                <p className="mt-1.5 text-xs text-slate-500">{total ? `${available} of ${total} units available · ${sold} sold` : "No units added yet"}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
