import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui";
import { approveAllAction, sendNowAction } from "../actions";
import { dubaiTime, OUTBOX_STATUS, Pill } from "../labels";
import { ReviewItem } from "./review-item";

export const metadata: Metadata = { title: "Waiting for you" };

export default async function ReviewPage({ searchParams }: PageProps<"/email/review">) {
  const { user, org } = await requireUser();
  const sp = await searchParams;
  const campaignId = typeof sp.campaign === "string" ? sp.campaign : undefined;
  const O = schema.emailOutbox;
  const R = schema.emailRecipients;
  const C = schema.emailCampaigns;
  const scope = and(eq(O.orgId, org.id), campaignId ? eq(O.campaignId, campaignId) : undefined);

  const [pending, scheduled] = await Promise.all([
    db
      .select({ o: O, name: R.name, email: R.email, campaign: C.name })
      .from(O)
      .innerJoin(R, eq(R.id, O.recipientId))
      .innerJoin(C, eq(C.id, O.campaignId))
      .where(and(scope, eq(O.status, "pending_review")))
      .orderBy(asc(O.createdAt))
      .limit(100),
    db
      .select({ o: O, name: R.name, email: R.email, campaign: C.name, campaignStatus: C.status })
      .from(O)
      .innerJoin(R, eq(R.id, O.recipientId))
      .innerJoin(C, eq(C.id, O.campaignId))
      .where(and(scope, inArray(O.status, ["approved", "sending", "sent"])))
      .orderBy(desc(O.sendAt))
      .limit(40),
  ]);
  const manage = canManage(user.role) || user.isPlatformAdmin;

  return (
    <>
      <PageHeader
        title="Waiting for you"
        subtitle={pending.length ? `${pending.length} email${pending.length > 1 ? "s" : ""} to read before they go out` : "Nothing waiting. New emails appear here as campaigns reach each person's next step."}
        actions={
          manage && (
            <div className="flex gap-2">
              {pending.length > 1 && (
                <form action={approveAllAction.bind(null, campaignId)}><button className="btn-primary">Approve all {pending.length}</button></form>
              )}
              <form action={sendNowAction}><button className="btn-secondary">Send due emails now</button></form>
            </div>
          )
        }
      />
      {campaignId && <p className="-mt-3 mb-4 text-sm"><Link href="/email/review" className="text-slate-500 hover:text-brand">Showing one campaign · show all</Link></p>}

      <div className="space-y-4">
        {pending.map(({ o, name, email, campaign }) => (
          <ReviewItem key={o.id} id={o.id} to={name ? `${name} <${email}>` : email} campaign={campaign} step={o.step + 1} subject={o.subject} body={o.body} canEdit={manage} />
        ))}
      </div>

      <section className="card mt-8 overflow-hidden">
        <h2 className="border-b border-line px-5 py-4 font-semibold">Scheduled and sent</h2>
        {scheduled.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">Nothing yet.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {scheduled.map(({ o, name, email, campaign, campaignStatus }) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <Pill s={OUTBOX_STATUS[o.status]} />
                <span className="min-w-0 flex-1 truncate"><span className="font-medium">{o.subject}</span> <span className="text-slate-500">to {name || email} · {campaign}</span></span>
                <span className="text-xs text-slate-500">
                  {o.status === "sent" ? `sent ${dubaiTime(o.sentAt)}` : campaignStatus === "paused" ? "campaign paused" : `goes ${dubaiTime(o.sendAt)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
