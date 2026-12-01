import type { Metadata } from "next";
import { headers } from "next/headers";
import { asc, count, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { Initials, PageHeader } from "@/components/ui";
import { toggleRoutingAction } from "../actions";
import { TeamForm } from "./team-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const session = await requireUser();
  const manager = canManage(session.user.role);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`;

  const team = await db
    .select({
      id: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      role: schema.users.role,
      brokerCardNo: schema.users.brokerCardNo,
      receivesLeads: schema.users.receivesLeads,
      open: count(schema.leads.id),
    })
    .from(schema.users)
    .leftJoin(schema.leads, eq(schema.leads.assignedToId, schema.users.id))
    .where(eq(schema.users.orgId, session.org.id))
    .groupBy(schema.users.id)
    .orderBy(asc(schema.users.name));

  const example = `curl -X POST ${origin}/api/v1/leads \\
  -H "x-api-key: ${manager ? session.org.apiKey : "<your API key>"}" \\
  -H "content-type: application/json" \\
  -d '{"name":"Test Lead","phone":"0501112233","source":"website","area":"JVC","budgetMax":1200000}'`;

  return (
    <>
      <PageHeader title="Settings" subtitle={session.org.name} />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold">Team</h2>
          <p className="text-xs text-slate-500">Agents with lead routing on receive new leads by round-robin.</p>
          <ul className="mt-4 divide-y divide-line">
            {team.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3">
                <Initials name={m.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{m.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {m.email}
                    {m.brokerCardNo ? ` · RERA ${m.brokerCardNo}` : ""}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="capitalize">{m.role} · {m.open} leads</p>
                  {manager ? (
                    <form action={toggleRoutingAction.bind(null, m.id)}>
                      <button className={m.receivesLeads ? "text-brand hover:underline" : "text-slate-400 hover:underline"}>
                        {m.receivesLeads ? "Gets new leads" : "Not getting leads"}
                      </button>
                    </form>
                  ) : (
                    <p className="text-slate-500">{m.receivesLeads ? "Gets new leads" : "Not getting leads"}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {manager && <TeamForm canAddManager={session.user.role === "owner"} />}
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">Lead intake API</h2>
          <p className="text-xs text-slate-500">
            Send leads from your website, Property Finder, Bayut, Meta or Zapier. Duplicates are merged automatically.
          </p>
          {manager ? (
            <>
              <p className="label mt-4">API key</p>
              <code className="block break-all rounded-lg bg-canvas px-3 py-2 font-mono text-xs">{session.org.apiKey}</code>
            </>
          ) : (
            <p className="mt-4 text-sm text-slate-500">Ask a manager for the API key.</p>
          )}
          <p className="label mt-4">Example</p>
          <pre className="overflow-x-auto rounded-lg bg-ink p-3 font-mono text-xs text-white/90">{example}</pre>
        </section>
      </div>
    </>
  );
}
