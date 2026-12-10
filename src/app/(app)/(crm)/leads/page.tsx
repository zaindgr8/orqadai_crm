import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { inTeam } from "@/server/team";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { leadScope } from "@/server/leads/access";
import { poolCount } from "@/server/leads/rotation";
import { formatBudget, formatPhone, SOURCE_GROUPS,
  SOURCE_LABELS, STATUS_LABELS, timeAgo } from "@/lib/labels";
import { Initials, PageHeader, ScoreBadge, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Leads" };

function pick<T extends readonly string[]>(values: T, v: unknown): T[number] | undefined {
  return typeof v === "string" && (values as readonly string[]).includes(v) ? (v as T[number]) : undefined;
}

export default async function LeadsPage({ searchParams }: PageProps<"/leads">) {
  const session = await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = pick(schema.leadStatusEnum.enumValues, sp.status);
  const source = pick(schema.leadSourceEnum.enumValues, sp.source);
  const agent = typeof sp.agent === "string" && sp.agent ? sp.agent : undefined;
  const manager = canManage(session.user.role);

  const filters: SQL[] = [leadScope(session)];
  if (status) filters.push(eq(schema.leads.status, status));
  if (source) filters.push(eq(schema.leads.source, source));
  if (agent && manager) filters.push(eq(schema.leads.assignedToId, agent));
  if (q) {
    const like = `%${q}%`;
    const digits = q.replace(/\D/g, "");
    filters.push(
      or(
        ilike(schema.leads.name, like),
        ilike(schema.leads.email, like),
        ilike(schema.leads.area, like),
        ...(digits.length >= 3 ? [ilike(schema.leads.phone, `%${digits}%`)] : []),
      )!,
    );
  }

  const [rows, agents] = await Promise.all([
    db
      .select({ lead: schema.leads, agentName: schema.users.name })
      .from(schema.leads)
      .leftJoin(schema.users, eq(schema.users.id, schema.leads.assignedToId))
      .where(and(...filters))
      .orderBy(desc(schema.leads.lastActivityAt))
      .limit(200),
    manager
      ? db
          .select({ id: schema.users.id, name: schema.users.name })
          .from(schema.users)
          .where(and(eq(schema.users.orgId, session.org.id), inTeam(session, schema.users.id)))
          .orderBy(schema.users.name)
      : Promise.resolve([]),
  ]);

  const pooled = await poolCount(db, session.org.id);

  return (
    <>
      <PageHeader
        title="Leads"
        subtitle={`${rows.length} ${rows.length === 1 ? "lead" : "leads"}${rows.length === 200 ? " (showing latest 200)" : ""}`}
        actions={<div className="flex gap-2"><Link href="/leads/pool" className="btn-secondary">Lead pool{pooled > 0 && <span className="pill ml-1 bg-coral text-ink">{pooled}</span>}</Link><Link href="/leads/import" className="btn-secondary">Import</Link><Link href="/leads/new" className="btn-primary">Add lead</Link></div>}
      />

      <form className="card mb-4 grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]" role="search">
        <input name="q" defaultValue={q} placeholder="Search name, phone, email, area…" className="input sm:col-span-2 lg:col-span-1" />
        <select name="status" defaultValue={status ?? ""} className="input">
          <option value="">All statuses</option>
          {schema.leadStatusEnum.enumValues.map((s) => (
            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
          ))}
        </select>
        <select name="source" defaultValue={source ?? ""} className="input">
          <option value="">All sources</option>
          {SOURCE_GROUPS.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.sources.map((s) => <option key={s} value={s}>{SOURCE_LABELS[s]}</option>)}
            </optgroup>
          ))}
        </select>
        {manager && (
          <select name="agent" defaultValue={agent ?? ""} className="input">
            <option value="">All agents</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        )}
        <button className="btn-secondary">Filter</button>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Lead</th>
              <th className="px-4 py-3 font-medium">Requirement</th>
              <th className="px-4 py-3 font-medium">Source</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Score</th>
              <th className="px-4 py-3 font-medium">Agent</th>
              <th className="px-4 py-3 font-medium">Last activity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ lead, agentName }) => (
              <tr key={lead.id} className="hover:bg-canvas">
                <td className="px-4 py-3">
                  <Link href={`/leads/${lead.id}`} className="font-medium hover:text-brand">{lead.name}</Link>
                  <p className="text-xs text-slate-500">{formatPhone(lead.phone)}</p>
                </td>
                <td className="px-4 py-3">
                  <p>{[lead.bedrooms != null ? `${lead.bedrooms}BR` : null, lead.propertyType, lead.area].filter(Boolean).join(" · ") || "—"}</p>
                  <p className="text-xs text-slate-500">{formatBudget(lead.budgetMin, lead.budgetMax, session.org.currency)}</p>
                </td>
                <td className="px-4 py-3">{SOURCE_LABELS[lead.source]}</td>
                <td className="px-4 py-3"><StatusBadge status={lead.status} /></td>
                <td className="px-4 py-3"><ScoreBadge score={lead.score} /></td>
                <td className="px-4 py-3">
                  {agentName ? (
                    <span className="inline-flex items-center gap-2"><Initials name={agentName} size="sm" />{agentName}</span>
                  ) : (
                    <span className="text-slate-400">Unassigned</span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-500">{timeAgo(lead.lastActivityAt)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">No leads match these filters.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
