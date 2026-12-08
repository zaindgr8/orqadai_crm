import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui";
import { removeSuppressionAction } from "../actions";
import { dubaiTime } from "../labels";
import { AddSuppressionForm } from "./form";

export const metadata: Metadata = { title: "Do not contact" };

const REASON: Record<string, string> = { unsubscribed: "Unsubscribed", bounced: "Bounced", manual: "Added by hand" };

export default async function DoNotContactPage() {
  const { user, org } = await requireUser();
  const rows = await db.select().from(schema.emailSuppressions).where(eq(schema.emailSuppressions.orgId, org.id)).orderBy(desc(schema.emailSuppressions.createdAt)).limit(1000);
  const manage = canManage(user.role) || user.isPlatformAdmin;

  return (
    <>
      <PageHeader title="Do not contact" subtitle="No campaign ever emails these addresses or domains. Unsubscribes and bounces are added for you." />
      {manage && <AddSuppressionForm />}
      <section className="card mt-6 overflow-hidden">
        {rows.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">Nobody yet.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                <span className="flex-1 font-medium">{r.entry}</span>
                <span className="text-xs text-slate-500">{REASON[r.reason] ?? r.reason} · {dubaiTime(r.createdAt)}</span>
                {manage && r.reason === "manual" && (
                  <form action={removeSuppressionAction.bind(null, r.id)}><button className="text-xs text-slate-500 hover:text-coral-dark">Remove</button></form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
