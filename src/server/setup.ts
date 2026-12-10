import "server-only";
import { and, count, eq, gt, inArray } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { orgHasProduct } from "@/server/products";
import { getWorkspace } from "@/engage/lib/tenant/workspaces";
import { setupSteps as engageSteps } from "@/engage/lib/tenant/onboarding";
import type { SetupStepKey } from "@/engage/lib/tenant/types";

/**
 * One "Get started" list for the whole of Orqad AI: every step is worked out from what is
 * actually connected or saved, and only the products the company has switched on appear.
 */
export type Step = { key: string; title: string; body: string; href: string; done: boolean; optional?: boolean; cta?: string };
export type StepGroup = { key: string; title: string; steps: Step[] };

const ENGAGE_STEPS: Partial<Record<SetupStepKey, Omit<Step, "key" | "done" | "optional">>> = {
  whatsapp: { title: "Connect your WhatsApp number", body: "Customers message your business number; replies come from the shared inbox and the AI agent.", href: "/engage/setup", cta: "Connect" },
  instagram: { title: "Connect Instagram", body: "Instagram DMs land in the same inbox as WhatsApp.", href: "/engage/setup", cta: "Connect" },
  business: { title: "Teach the AI agent about your business", body: "Projects, prices, areas and FAQs. Upload a brochure or price list and it reads it for you.", href: "/engage/setup", cta: "Fill in" },
  agent: { title: "AI agent goes live", body: "The Orqad AI team checks your agent and switches it on, usually within a day of the step above.", href: "/engage/setup", cta: "See status" },
};

export async function loadSetup(
  session: { user: { id: string; role: string }; org: { id: string; products?: string[] | null } },
  engageWorkspace: string | null,
): Promise<StepGroup[]> {
  const org = session.org;
  const has = (p: "crm" | "engage" | "email") => orgHasProduct(org, p);
  const LC = schema.leadConnections;

  const [[people], ai, [sources], [meta], [portals], [leads], [contacted], website, mailboxes, [campaigns], ws] = await Promise.all([
    db.select({ n: count() }).from(schema.users).where(and(eq(schema.users.orgId, org.id), eq(schema.users.isActive, true))),
    db.select({ orgId: schema.aiSettings.orgId }).from(schema.aiSettings).where(eq(schema.aiSettings.orgId, org.id)).limit(1),
    db.select({ n: count() }).from(LC).where(and(eq(LC.orgId, org.id), gt(LC.eventCount, 0))),
    db.select({ n: count() }).from(schema.metaConnections).where(and(eq(schema.metaConnections.orgId, org.id), eq(schema.metaConnections.status, "connected"))),
    db.select({ n: count() }).from(schema.portalCredentials).where(and(eq(schema.portalCredentials.orgId, org.id), eq(schema.portalCredentials.status, "connected"))),
    db.select({ n: count() }).from(schema.leads).where(eq(schema.leads.orgId, org.id)),
    db
      .select({ n: count() })
      .from(schema.activities)
      .where(and(eq(schema.activities.orgId, org.id), inArray(schema.activities.type, ["call", "whatsapp"]))),
    db.select({ id: LC.id, eventCount: LC.eventCount }).from(LC).where(and(eq(LC.orgId, org.id), eq(LC.kind, "webhook"), eq(LC.source, "website"))).limit(1),
    has("email") ? db.select({ status: schema.emailMailboxes.status }).from(schema.emailMailboxes).where(eq(schema.emailMailboxes.orgId, org.id)) : [],
    has("email") ? db.select({ n: count() }).from(schema.emailCampaigns).where(eq(schema.emailCampaigns.orgId, org.id)) : [{ n: 0 }],
    has("engage") && engageWorkspace ? getWorkspace(engageWorkspace).catch(() => null) : null,
  ]);

  const groups: StepGroup[] = [
    {
      key: "company",
      title: "Your company",
      steps: [
        { key: "team", title: "Invite your team", body: "Add heads, managers and agents and say who reports to whom. Each gets their own sign-in, and leads are shared out fairly.", href: "/team", done: people.n > 1, cta: "Invite" },
        { key: "ai", title: "Connect an AI provider", body: "Paste one key (OpenAI, Anthropic or Gemini). It powers lead scoring, the assistant and AI-written emails.", href: "/settings#ai-assistant", done: ai.length > 0, optional: true, cta: "Connect" },
      ],
    },
  ];

  if (has("crm")) {
    groups.push({
      key: "crm",
      title: "CRM: get leads in",
      steps: [
        { key: "website", title: "Put a lead form on your website", body: "Copy one block of HTML into your site. Every enquiry arrives as a lead in seconds, no developer needed.", href: "#website-form", done: (website[0]?.eventCount ?? 0) > 0, cta: "Get the form" },
        { key: "sources", title: "Connect portals and ads", body: "Property Finder, Bayut, Dubizzle, Facebook and Google lead forms. Most take a couple of minutes.", href: "/integrations", done: sources.n + meta.n + portals.n > 0, cta: "Choose a source" },
        { key: "lead", title: "Add your first lead", body: "Or import a spreadsheet of the leads you already have.", href: "/leads/new", done: leads.n > 0, cta: "Add a lead" },
        { key: "contact", title: "Log a call or WhatsApp", body: "One tap on any lead. Your reports and response times fill in by themselves.", href: "/leads", done: contacted.n > 0, cta: "Open leads" },
      ],
    });
  }

  if (has("engage")) {
    const steps: Step[] = ws
      ? engageSteps(ws, 1)
          .filter((s) => ENGAGE_STEPS[s.key])
          .map((s) => ({ key: `engage-${s.key}`, done: s.done, optional: s.optional, ...ENGAGE_STEPS[s.key]! }))
      : [{ key: "engage-open", title: "Open Engage", body: "Your WhatsApp and Instagram inbox with an AI agent. Open it once to set it up.", href: "/engage", done: false, cta: "Open" }];
    groups.push({ key: "engage", title: "Engage: WhatsApp, Instagram and AI agent", steps });
  }

  if (has("email")) {
    groups.push({
      key: "email",
      title: "Email: campaigns from your own mailbox",
      steps: [
        { key: "mailbox", title: "Connect a mailbox", body: "Gmail, Outlook, Zoho or any work email. Emails go out from you, not a bulk sender.", href: "/email/mailboxes", done: mailboxes.some((m) => m.status === "active"), cta: "Connect" },
        { key: "campaign", title: "Create your first campaign", body: "Say what you are offering; AI writes the emails and nothing is sent without your OK.", href: "/email#new", done: campaigns.n > 0, cta: "Create" },
      ],
    });
  }

  return groups;
}

export function progress(groups: StepGroup[]) {
  const required = groups.flatMap((g) => g.steps).filter((s) => !s.optional);
  return { done: required.filter((s) => s.done).length, total: required.length };
}
