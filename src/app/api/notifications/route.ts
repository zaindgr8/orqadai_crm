import { NextResponse } from "next/server";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { getCurrentUser, orgHasAccess } from "@/server/auth";

/** Unread count and latest notifications for the bell (polled by the browser). */
export async function GET() {
  const session = await getCurrentUser();
  if (!session || !orgHasAccess(session.org)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const mine = eq(schema.notifications.userId, session.user.id);
  const [[{ unread }], items] = await Promise.all([
    db.select({ unread: count() }).from(schema.notifications).where(and(mine, isNull(schema.notifications.readAt))),
    db
      .select({
        id: schema.notifications.id,
        title: schema.notifications.title,
        body: schema.notifications.body,
        leadId: schema.notifications.leadId,
        readAt: schema.notifications.readAt,
        createdAt: schema.notifications.createdAt,
      })
      .from(schema.notifications)
      .where(mine)
      .orderBy(desc(schema.notifications.createdAt))
      .limit(8),
  ]);
  return NextResponse.json({ unread, items }, { headers: { "cache-control": "no-store" } });
}
