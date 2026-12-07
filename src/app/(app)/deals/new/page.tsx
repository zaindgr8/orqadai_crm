import type { Metadata } from "next";
import { and, desc, eq, notInArray } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { leadScope } from "@/server/leads/access";
import { nowMs } from "@/lib/labels";
import { PageHeader } from "@/components/ui";
import { NewDealForm } from "./new-deal-form";

export const metadata: Metadata = { title: "Record a deal" };

export default async function NewDealPage({ searchParams }: PageProps<"/deals/new">) {
  const session = await requireUser();
  const sp = await searchParams;
  const manager = canManage(session.user.role);
  const [leads, agents, projects] = await Promise.all([
    db
      .select({ id: schema.leads.id, name: schema.leads.name, status: schema.leads.status, budgetMax: schema.leads.budgetMax, purpose: schema.leads.purpose })
      .from(schema.leads)
      .where(and(leadScope(session), notInArray(schema.leads.status, ["lost"])))
      .orderBy(desc(schema.leads.lastActivityAt))
      .limit(300),
    manager
      ? db.select({ id: schema.users.id, name: schema.users.name }).from(schema.users).where(and(eq(schema.users.orgId, session.org.id), eq(schema.users.isActive, true))).orderBy(schema.users.name)
      : Promise.resolve([]),
    db.select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(eq(schema.projects.orgId, session.org.id)).orderBy(schema.projects.name),
  ]);
  const leadId = typeof sp.lead === "string" && leads.some((l) => l.id === sp.lead) ? sp.lead : "";
  const today = new Date(nowMs() + 4 * 3_600_000).toISOString().slice(0, 10);

  return (
    <>
      <PageHeader title="Record a deal" subtitle="Log the booking once. Orqad AI CRM works out the commission, each person's share, and tracks the invoice until it is paid." />
      <NewDealForm leads={leads} agents={agents} projects={projects} leadId={leadId} today={today} currency={session.org.currency} />
    </>
  );
}
