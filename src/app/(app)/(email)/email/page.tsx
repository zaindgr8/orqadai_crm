import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui";
import { nowMs } from "@/lib/labels";
import { dubaiDayStart } from "@/server/email/outreach/window";
import { CAMPAIGN_STATUS, Pill } from "./labels";
import { NewCampaignForm } from "./new-campaign-form";

export const metadata: Metadata = { title: "Email campaigns" };

export default async function EmailHome() {
  const { org } = await requireUser();
  const O = schema.emailOutbox;
  const R = schema.emailRecipients;
  const C = schema.emailCampaigns;

  const [campaigns, [counts], mailboxes, perCampaign, aiSet] = await Promise.all([
    db.select().from(C).where(eq(C.orgId, org.id)).orderBy(desc(C.createdAt)).limit(100),
    db
      .select({
        waiting: sql<number>`count(*) filter (where ${O.status} = 'pending_review')::int`,
        sentToday: sql<number>`count(*) filter (where ${O.status} = 'sent' and ${O.sentAt} >= ${dubaiDayStart(new Date()).toISOString()}::timestamptz)::int`,
        sent: sql<number>`count(*) filter (where ${O.status} = 'sent')::int`,
        problems: sql<number>`count(*) filter (where ${O.status} in ('failed','blocked'))::int`,
      })
      .from(O)
      .where(eq(O.orgId, org.id)),
    db.select({ id: schema.emailMailboxes.id, status: schema.emailMailboxes.status }).from(schema.emailMailboxes).where(eq(schema.emailMailboxes.orgId, org.id)),
    db
      .select({
        id: R.campaignId,
        people: sql<number>`count(*)::int`,
        replied: sql<number>`count(*) filter (where ${R.status} = 'replied')::int`,
        reached: sql<number>`count(*) filter (where ${R.lastSentAt} is not null)::int`,
      })
      .from(R)
      .where(eq(R.orgId, org.id))
      .groupBy(R.campaignId),
    db.select({ orgId: schema.aiSettings.orgId }).from(schema.aiSettings).where(eq(schema.aiSettings.orgId, org.id)).limit(1),
  ]);
  const stats = new Map(perCampaign.map((p) => [p.id, p]));
  const [{ replies }] = await db
    .select({ replies: sql<number>`count(*)::int` })
    .from(R)
    .where(and(eq(R.orgId, org.id), eq(R.status, "replied"), gte(R.repliedAt, new Date(nowMs() - 30 * 86_400_000))));

  const setup = [
    { done: mailboxes.some((m) => m.status === "active"), label: "Connect a mailbox to send from", href: "/email/mailboxes" },
    { done: aiSet.length > 0, label: "Connect an AI provider so it can write emails (optional)", href: "/settings" },
    { done: campaigns.length > 0, label: "Create your first campaign", href: "#new" },
  ];

  return (
    <>
      <PageHeader title="Email campaigns" subtitle="Personal emails from your own mailbox, written with AI, sent only with your OK." />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Waiting for you" value={counts.waiting} href="/email/review" tone={counts.waiting ? "text-coral-dark" : ""} />
        <Stat label="Sent today" value={counts.sentToday} />
        <Stat label="Sent in total" value={counts.sent} />
        <Stat label="Replies (30 days)" value={replies} />
      </div>

      {setup.some((x) => !x.done) && (
        <section className="card mb-6 p-5">
          <h2 className="font-semibold">Get set up</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {setup.map((x) => (
              <li key={x.label} className="flex items-center gap-2">
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${x.done ? "bg-emerald-500 text-white" : "border border-slate-300"}`}>{x.done ? "✓" : ""}</span>
                {x.done ? <span className="text-slate-500 line-through">{x.label}</span> : <Link href={x.href} className="hover:text-brand">{x.label}</Link>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {counts.problems > 0 && (
        <p className="mb-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {counts.problems} email{counts.problems > 1 ? "s" : ""} failed or were blocked by the pre-send check. Open the campaign to see why.
        </p>
      )}

      <section className="card mb-6 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-semibold">Campaigns</h2>
        </div>
        {campaigns.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">No campaigns yet. Create one below.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-2 font-medium">Campaign</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 text-right font-medium">Emails</th>
                <th className="px-3 py-2 text-right font-medium">People</th>
                <th className="px-3 py-2 text-right font-medium">Reached</th>
                <th className="px-5 py-2 text-right font-medium">Replied</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {campaigns.map((c) => {
                const st = stats.get(c.id);
                return (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <Link href={`/email/campaigns/${c.id}`} className="font-medium hover:text-brand">{c.name}</Link>
                    </td>
                    <td className="px-3 py-3"><Pill s={CAMPAIGN_STATUS[c.status]} /></td>
                    <td className="px-3 py-3 text-right">{c.steps.length}</td>
                    <td className="px-3 py-3 text-right">{st?.people ?? 0}</td>
                    <td className="px-3 py-3 text-right">{st?.reached ?? 0}</td>
                    <td className="px-5 py-3 text-right">{st?.replied ?? 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section id="new" className="card p-5">
        <h2 className="font-semibold">New campaign</h2>
        <p className="mt-1 text-sm text-slate-500">Name it and say what it offers. You&apos;ll write the emails (or let AI write them) and choose who gets them next.</p>
        <NewCampaignForm />
      </section>
    </>
  );
}

function Stat({ label, value, href, tone = "" }: { label: string; value: number; href?: string; tone?: string }) {
  const body = (
    <div className="card p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${tone}`}>{value}</p>
    </div>
  );
  return href ? <Link href={href} className="block hover:opacity-90">{body}</Link> : body;
}
