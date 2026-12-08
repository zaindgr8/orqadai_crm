import type { Metadata } from "next";
import { and, asc, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui";
import { dubaiDayStart } from "@/server/email/outreach/window";
import { deleteMailboxAction, setMailboxPausedAction } from "../actions";
import { MailboxForm, TestButton } from "./forms";

export const metadata: Metadata = { title: "Mailboxes" };

export default async function MailboxesPage() {
  const { user, org } = await requireUser();
  const M = schema.emailMailboxes;
  const O = schema.emailOutbox;
  const [boxes, today] = await Promise.all([
    db.select().from(M).where(eq(M.orgId, org.id)).orderBy(asc(M.createdAt)),
    db
      .select({ id: O.mailboxId, n: sql<number>`count(*)::int` })
      .from(O)
      .where(and(eq(O.orgId, org.id), eq(O.status, "sent"), gte(O.sentAt, dubaiDayStart(new Date()))))
      .groupBy(O.mailboxId),
  ]);
  const sent = new Map(today.map((t) => [t.id, t.n]));
  const manage = canManage(user.role) || user.isPlatformAdmin;

  return (
    <>
      <PageHeader title="Mailboxes" subtitle="Campaigns send from your own email account, so replies land in your normal inbox." />

      <div className="space-y-4">
        {boxes.map((m) => (
          <section key={m.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{m.fromName} &lt;{m.fromEmail}&gt;</p>
                <p className="text-sm text-slate-500">
                  {m.smtpHost}:{m.smtpPort} · {sent.get(m.id) ?? 0} of {m.dailyLimit} sent today
                </p>
                {m.status === "error" && <p className="mt-1 text-sm text-coral-dark">Not sending: {m.lastError}</p>}
                {m.status === "paused" && <p className="mt-1 text-sm text-amber-700">Paused: campaigns using it wait.</p>}
              </div>
              {manage && (
                <div className="flex flex-wrap items-center gap-2">
                  <TestButton id={m.id} />
                  <form action={setMailboxPausedAction.bind(null, m.id, m.status !== "paused")}>
                    <button className="btn-secondary">{m.status === "paused" ? "Resume" : "Pause"}</button>
                  </form>
                  <form action={deleteMailboxAction.bind(null, m.id)}>
                    <button className="text-sm text-slate-500 hover:text-coral-dark">Remove</button>
                  </form>
                </div>
              )}
            </div>
            {manage && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm text-slate-500 hover:text-brand">Edit settings</summary>
                <MailboxForm mailbox={{ id: m.id, fromName: m.fromName, fromEmail: m.fromEmail, smtpHost: m.smtpHost, smtpPort: m.smtpPort, smtpUser: m.smtpUser, dailyLimit: m.dailyLimit, signature: m.signature ?? "" }} />
              </details>
            )}
          </section>
        ))}
      </div>

      {manage && (
        <section className="card mt-6 p-5">
          <h2 className="font-semibold">{boxes.length ? "Add another mailbox" : "Connect your mailbox"}</h2>
          <div className="mt-2 grid gap-2 text-sm text-slate-600 md:grid-cols-3">
            <p><b>Gmail / Google Workspace:</b> smtp.gmail.com, port 587. Turn on 2-step verification, then make an <a className="underline" href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">app password</a> and paste it below.</p>
            <p><b>Microsoft 365 / Outlook:</b> smtp.office365.com, port 587, your email and password (your admin may need to allow SMTP sign-in).</p>
            <p><b>Zoho Mail:</b> smtp.zoho.com, port 465, your email and an app-specific password.</p>
          </div>
          <MailboxForm />
          <p className="mt-3 text-xs text-slate-500">
            Start new mailboxes at 20-30 emails a day and raise it slowly. Passwords are stored encrypted and are never shown again.
          </p>
        </section>
      )}
    </>
  );
}
