import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth";
import { timeAgo } from "@/lib/labels";
import { PageHeader } from "@/components/ui";
import { markNotificationsReadAction } from "../actions";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const session = await requireUser();
  const items = await db
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, session.user.id))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(100);
  const unread = items.filter((n) => !n.readAt).length;

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle={unread ? `${unread} new` : "You're all caught up"}
        actions={
          unread > 0 ? (
            <form action={markNotificationsReadAction}>
              <button className="btn-secondary">Mark all read</button>
            </form>
          ) : null
        }
      />
      <ul className="card divide-y divide-line">
        {items.map((n) => (
          <li key={n.id}>
            <Link href={n.leadId ? `/leads/${n.leadId}` : "#"} className="flex gap-3 px-5 py-4 hover:bg-canvas">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-line" : "bg-coral"}`} />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{n.title}</span>
                {n.body && <span className="block text-sm text-slate-500">{n.body}</span>}
                <span className="block text-xs text-slate-400">{timeAgo(n.createdAt)}</span>
              </span>
            </Link>
          </li>
        ))}
        {items.length === 0 && <li className="px-5 py-10 text-center text-sm text-slate-500">No notifications yet. New leads and assignments will show here.</li>}
      </ul>
    </>
  );
}
