import type { Metadata } from "next";
import { headers } from "next/headers";
import { and, asc, count, desc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { Initials, PageHeader } from "@/components/ui";
import { toggleRoutingAction } from "../actions";
import { TeamForm } from "./team-form";
import { AiAssistant } from "./ai-assistant";
import { AiKeyForm } from "./ai-key-form";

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
      isActive: schema.users.isActive,
      open: count(schema.leads.id),
    })
    .from(schema.users)
    .leftJoin(schema.leads, eq(schema.leads.assignedToId, schema.users.id))
    .where(eq(schema.users.orgId, session.org.id))
    .groupBy(schema.users.id)
    .orderBy(asc(schema.users.name));

  const tokens = await db
    .select({ id: schema.apiTokens.id, name: schema.apiTokens.name, prefix: schema.apiTokens.prefix, lastUsedAt: schema.apiTokens.lastUsedAt, createdAt: schema.apiTokens.createdAt })
    .from(schema.apiTokens)
    .where(and(eq(schema.apiTokens.userId, session.user.id), isNull(schema.apiTokens.revokedAt)))
    .orderBy(desc(schema.apiTokens.createdAt));

  const [ai] = await db
    .select({ provider: schema.aiSettings.provider, model: schema.aiSettings.model, keyLast4: schema.aiSettings.keyLast4, autoAct: schema.aiSettings.autoAct, updatedAt: schema.aiSettings.updatedAt })
    .from(schema.aiSettings)
    .where(eq(schema.aiSettings.orgId, session.org.id))
    .limit(1);

  const example = `curl -X POST ${origin}/api/v1/leads \\
  -H "x-api-key: ${manager ? session.org.apiKey : "<your API key>"}" \\
  -H "content-type: application/json" \\
  -d '{"name":"Test Lead","phone":"0501112233","source":"website","area":"JVC","budgetMax":1200000}'`;

  return (
    <>
      <PageHeader title="Settings" subtitle={session.org.name} />
      <section className="card mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="eyebrow">Your plan</p>
          <p className="mt-1 font-display text-xl font-bold">
            {team.filter((m) => m.isActive).length} of {session.org.seats} users in use
          </p>
          <p className="text-sm text-slate-500">
            {session.org.accessUntil
              ? `Renews on ${session.org.accessUntil.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dubai" })}`
              : "No end date"}
            {" · Every feature included"}
          </p>
        </div>
        <p className="max-w-xs text-sm text-slate-500">Need more users or want to renew? Contact Devmate Solutions and we&apos;ll update your plan the same day.</p>
      </section>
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

        <section id="lead-api" className="card scroll-mt-6 p-5">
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

      <section id="ai-assistant" className="card mt-6 scroll-mt-6 p-5">
        <p className="eyebrow">New</p>
        <h2 className="font-semibold">AI assistant</h2>
        <p className="mb-4 max-w-2xl text-xs text-slate-500">
          Chat with PropMate using your own Claude, ChatGPT, Gemini or Muse Spark key. It answers questions about leads, listings and reports, and does the work for you:
          logs calls, books site visits, adds listings and more. Everyone in your team uses the company key, and each person only sees what they can see in PropMate.
        </p>
        <AiKeyForm
          current={ai ? { ...ai, updatedAt: ai.updatedAt.toISOString() } : null}
          canEdit={manager}
          isOwner={session.user.role === "owner"}
        />
      </section>

      <section id="ai-connector" className="card mt-6 scroll-mt-6 p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">Connect outside AI apps (PropMate MCP)</h2>
            <p className="max-w-2xl text-xs text-slate-500">
              Use PropMate from Claude, Cursor, Meta Muse or any MCP-compatible assistant. Ask about your leads, tasks and reports in plain English, and let it log calls,
              book site visits and update statuses for you. It sees exactly what you can see in PropMate.
            </p>
          </div>
        </div>
        <AiAssistant
          endpoint={`${origin}/api/mcp`}
          tokens={tokens.map((t) => ({ ...t, lastUsedAt: t.lastUsedAt?.toISOString() ?? null, createdAt: t.createdAt.toISOString() }))}
        />
      </section>
    </>
  );
}
