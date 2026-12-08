import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { readUnsubscribeToken } from "@/server/email/outreach/engine";
import { unsubscribeAction } from "./actions";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

/** The link at the bottom of every campaign email. A button, not the link itself, unsubscribes,
 *  so mail scanners that open links can't unsubscribe people by accident. */
export default async function UnsubscribePage({ params, searchParams }: PageProps<"/u/[token]">) {
  const { token } = await params;
  const done = (await searchParams).done === "1";
  const id = readUnsubscribeToken(token);
  const [r] = id
    ? await db.select({ email: schema.emailRecipients.email, org: schema.organizations.name }).from(schema.emailRecipients).innerJoin(schema.organizations, eq(schema.organizations.id, schema.emailRecipients.orgId)).where(eq(schema.emailRecipients.id, id)).limit(1)
    : [];

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="card w-full max-w-md p-8 text-center">
        {!r ? (
          <p className="text-slate-600">This unsubscribe link isn&apos;t valid. If you keep getting emails, reply to one and ask to be removed.</p>
        ) : done ? (
          <>
            <h1 className="font-display text-2xl font-bold">You&apos;re unsubscribed</h1>
            <p className="mt-3 text-slate-600">{r.org} won&apos;t email {r.email} again.</p>
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold">Unsubscribe?</h1>
            <p className="mt-3 text-slate-600">Stop emails from {r.org} to {r.email}.</p>
            <form action={unsubscribeAction.bind(null, token)} className="mt-6">
              <button className="btn-primary w-full">Unsubscribe</button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
