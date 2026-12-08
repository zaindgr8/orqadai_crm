import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { SOURCE_LABELS, STATUS_LABELS } from "@/lib/labels";
import { MERGE_TAGS } from "@/server/email/outreach/merge";
import { CAMPAIGN_STATUS, dubaiTime, OUTBOX_STATUS, Pill, RECIPIENT_STATUS } from "../../labels";
import { CampaignEditor } from "./editor";
import { AddRecipientsForm } from "./add-recipients";
import { recipientAction } from "../../actions";

export const metadata: Metadata = { title: "Email campaign" };

export default async function CampaignPage({ params }: PageProps<"/email/campaigns/[id]">) {
  const { id } = await params;
  const { user, org } = await requireUser();
  const [c] = await db.select().from(schema.emailCampaigns).where(and(eq(schema.emailCampaigns.id, id), eq(schema.emailCampaigns.orgId, org.id))).limit(1);
  if (!c) notFound();
  const R = schema.emailRecipients;
  const O = schema.emailOutbox;

  const [mailboxes, recipients, [counts], problems, lastSent] = await Promise.all([
    db.select({ id: schema.emailMailboxes.id, fromEmail: schema.emailMailboxes.fromEmail, fromName: schema.emailMailboxes.fromName, status: schema.emailMailboxes.status }).from(schema.emailMailboxes).where(eq(schema.emailMailboxes.orgId, org.id)),
    db.select().from(R).where(eq(R.campaignId, id)).orderBy(desc(R.createdAt)).limit(300),
    db
      .select({
        people: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${R.status} = 'active')::int`,
        replied: sql<number>`count(*) filter (where ${R.status} = 'replied')::int`,
        stopped: sql<number>`count(*) filter (where ${R.status} in ('bounced','unsubscribed','stopped'))::int`,
      })
      .from(R)
      .where(eq(R.campaignId, id)),
    db.select().from(O).where(and(eq(O.campaignId, id), inArray(O.status, ["failed", "blocked"]))).orderBy(desc(O.createdAt)).limit(10),
    db.select({ recipientId: O.recipientId, status: O.status, step: O.step, at: sql<Date>`coalesce(${O.sentAt}, ${O.sendAt})` }).from(O).where(eq(O.campaignId, id)).orderBy(desc(O.createdAt)).limit(600),
  ]);
  const latest = new Map<string, (typeof lastSent)[number]>();
  for (const x of lastSent) if (!latest.has(x.recipientId)) latest.set(x.recipientId, x);
  const [waiting] = await db.select({ n: sql<number>`count(*)::int` }).from(O).where(and(eq(O.campaignId, id), eq(O.status, "pending_review")));
  const manage = canManage(user.role) || user.isPlatformAdmin;
  const mailbox = mailboxes.find((m) => m.id === c.mailboxId);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/email" className="text-sm text-slate-500 hover:text-brand">← Campaigns</Link>
          <h1 className="mt-1 flex items-center gap-3 text-2xl font-bold">{c.name} <Pill s={CAMPAIGN_STATUS[c.status]} /></h1>
          <p className="mt-1 text-sm text-slate-500">
            {counts.people} people · {counts.active} in sequence · {counts.replied} replied · {counts.stopped} stopped
            {mailbox ? ` · from ${mailbox.fromEmail}` : ""}
          </p>
        </div>
        {waiting.n > 0 && <Link href={`/email/review?campaign=${c.id}`} className="btn-primary">{waiting.n} waiting for your OK →</Link>}
      </div>

      {mailbox && mailbox.status !== "active" && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          The mailbox {mailbox.fromEmail} is {mailbox.status === "error" ? "failing to sign in" : "paused"}, so nothing sends. <Link href="/email/mailboxes" className="underline">Fix it in Mailboxes</Link>.
        </p>
      )}
      {problems.length > 0 && (
        <section className="card mb-6 p-5">
          <h2 className="font-semibold text-coral-dark">Didn&apos;t send</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {problems.map((p) => (
              <li key={p.id}><Pill s={OUTBOX_STATUS[p.status]} /> <span className="font-medium">{p.subject}</span> <span className="text-slate-500">· {p.error}</span></li>
            ))}
          </ul>
        </section>
      )}

      <CampaignEditor
        campaign={{
          id: c.id, name: c.name, brief: c.brief ?? "", mailboxId: c.mailboxId ?? "", steps: c.steps, status: c.status,
          sendStartHour: c.sendStartHour, sendEndHour: c.sendEndHour, weekdaysOnly: c.weekdaysOnly, autopilot: c.autopilot,
        }}
        mailboxes={mailboxes.map((m) => ({ id: m.id, label: `${m.fromName} <${m.fromEmail}>` }))}
        tags={[...MERGE_TAGS]}
        canEdit={manage}
      />

      <section className="card mt-6 p-5">
        <h2 className="font-semibold">People</h2>
        {manage && (
          <AddRecipientsForm
            campaignId={c.id}
            statuses={Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))}
            sources={Object.entries(SOURCE_LABELS).map(([value, label]) => ({ value, label }))}
          />
        )}
        {recipients.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Nobody yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2 font-medium">Person</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Last email</th>
                  <th className="px-3 py-2 font-medium">Next</th>
                  {manage && <th className="py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recipients.map((r) => {
                  const l = latest.get(r.id);
                  return (
                    <tr key={r.id}>
                      <td className="py-2">
                        <p className="font-medium">{r.leadId ? <Link href={`/leads/${r.leadId}`} className="hover:text-brand">{r.name || r.email}</Link> : r.name || r.email}</p>
                        <p className="text-xs text-slate-500">{r.email}</p>
                      </td>
                      <td className="px-3 py-2"><Pill s={RECIPIENT_STATUS[r.status]} /></td>
                      <td className="px-3 py-2 text-xs text-slate-600">{l ? <>Email {l.step + 1}: {OUTBOX_STATUS[l.status].label.toLowerCase()} · {dubaiTime(new Date(l.at))}</> : "—"}</td>
                      <td className="px-3 py-2 text-xs text-slate-600">{r.status === "active" && r.nextAt ? `Email ${r.nextStep + 1} · ${dubaiTime(r.nextAt)}` : "—"}</td>
                      {manage && (
                        <td className="py-2 text-right">
                          <div className="flex justify-end gap-1">
                            {r.status === "active" && (
                              <>
                                <form action={recipientAction.bind(null, c.id, r.id, "replied")}><button className="btn-secondary h-7 px-2 text-xs">They replied</button></form>
                                <form action={recipientAction.bind(null, c.id, r.id, "stopped")}><button className="btn-secondary h-7 px-2 text-xs">Stop</button></form>
                              </>
                            )}
                            {!r.lastSentAt && <form action={recipientAction.bind(null, c.id, r.id, "remove")}><button className="btn-secondary h-7 px-2 text-xs">Remove</button></form>}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
