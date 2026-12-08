import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { formatMoney, PROJECT_STATUS_LABELS, UNIT_STATUS_LABELS, UNIT_STATUS_STYLES } from "@/lib/labels";
import { setUnitStatusAction } from "@/app/(app)/inventory-actions";
import { AddUnitForm } from "../project-forms";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params, searchParams }: PageProps<"/projects/[id]">) {
  const session = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [p] = await db.select().from(schema.projects).where(and(eq(schema.projects.id, id), eq(schema.projects.orgId, session.org.id))).limit(1);
  if (!p) notFound();
  const filter = sp.show === "available" ? "available" : "all";
  const allUnits = await db.select().from(schema.units).where(eq(schema.units.projectId, p.id)).orderBy(asc(schema.units.unitNo));
  const units = filter === "available" ? allUnits.filter((u) => u.status === "available") : allUnits;
  const count = (s: schema.UnitStatus) => allUnits.filter((u) => u.status === s).length;
  const manager = canManage(session.user.role);

  return (
    <>
      <Link href="/projects" className="text-sm text-slate-500 hover:text-ink">← All projects</Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs text-slate-400">{p.developer ?? "Developer not set"} · {PROJECT_STATUS_LABELS[p.status]}</p>
          <h1 className="mt-1 text-2xl font-bold">{p.name}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {p.area ?? "Area not set"}
            {p.handover ? ` · Handover ${p.handover}` : ""}
            {p.paymentPlan ? ` · Payment plan ${p.paymentPlan}` : ""}
            {p.startingPrice ? ` · From ${formatMoney(p.startingPrice)}` : ""}
          </p>
        </div>
        {manager && <Link href={`/projects/${p.id}/edit`} className="btn-secondary">Edit project</Link>}
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        {(["available", "reserved", "sold"] as const).map((s) => (
          <div key={s} className="card p-4">
            <p className="text-xs text-slate-500">{UNIT_STATUS_LABELS[s]}</p>
            <p className="mt-1 font-display text-2xl font-bold">{count(s)}</p>
          </div>
        ))}
      </div>

      {p.description && <p className="card mt-6 whitespace-pre-wrap p-5 text-sm text-slate-700">{p.description}</p>}

      <section className="card mt-6 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Units</h2>
          <div className="flex rounded-lg border border-line p-1 text-xs">
            <Link href={{ query: {} }} className={`rounded-md px-3 py-1 ${filter === "all" ? "bg-ink text-white" : ""}`}>All ({allUnits.length})</Link>
            <Link href={{ query: { show: "available" } }} className={`rounded-md px-3 py-1 ${filter === "available" ? "bg-ink text-white" : ""}`}>Available ({count("available")})</Link>
          </div>
        </div>
        <div className="-mx-2 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-slate-400">
                <th className="px-2 pb-2 font-medium">Unit</th>
                <th className="px-2 pb-2 font-medium">Type</th>
                <th className="px-2 pb-2 text-right font-medium">Beds</th>
                <th className="px-2 pb-2 text-right font-medium">Size</th>
                <th className="px-2 pb-2 text-right font-medium">Price</th>
                <th className="px-2 pb-2 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {units.map((u) => (
                <tr key={u.id}>
                  <td className="px-2 py-2 font-medium">{u.unitNo}</td>
                  <td className="px-2 py-2">{u.unitType ?? "—"}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{u.bedrooms == null ? "—" : u.bedrooms === 0 ? "Studio" : u.bedrooms}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{u.sizeSqft ? `${u.sizeSqft.toLocaleString()} sq ft` : "—"}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{u.price ? formatMoney(u.price) : "—"}</td>
                  <td className="px-2 py-2 text-right">
                    <form action={setUnitStatusAction.bind(null, u.id)} className="inline-flex items-center gap-1">
                      <select name="status" defaultValue={u.status} key={u.status} className={`rounded-full border-0 px-2 py-0.5 text-xs font-medium ${UNIT_STATUS_STYLES[u.status]}`}>
                        {Object.entries(UNIT_STATUS_LABELS).map(([k, v]) => <option key={k} value={k} className="bg-white text-ink">{v}</option>)}
                      </select>
                      <button className="text-xs text-brand hover:underline">Save</button>
                    </form>
                  </td>
                </tr>
              ))}
              {units.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-2 py-8 text-center text-slate-500">{allUnits.length ? "No available units." : "No units yet."}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {manager && <AddUnitForm projectId={p.id} />}
      </section>
    </>
  );
}
