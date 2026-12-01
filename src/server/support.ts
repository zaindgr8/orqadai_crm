import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "./db";
import { integrationName } from "@/lib/integrations";

type Session = { user: schema.User; org: schema.Organization };

/** Record a request for Devmate and notify every Devmate admin. */
export async function notifyDevmate(session: Session, feature: string, message: string | null) {
  await db.insert(schema.supportRequests).values({ orgId: session.org.id, userId: session.user.id, feature, message });
  const admins = await db.select({ id: schema.users.id, orgId: schema.users.orgId }).from(schema.users).where(and(eq(schema.users.isPlatformAdmin, true), eq(schema.users.isActive, true)));
  if (admins.length) {
    await db.insert(schema.notifications).values(
      admins.map((a) => ({
        orgId: a.orgId,
        userId: a.id,
        type: "system" as const,
        title: `${session.org.name}: ${feature === "support" ? "support request" : `wants ${integrationName(feature)}`}`,
        body: `${session.user.name} · ${session.user.email}${message ? ` · ${message.slice(0, 140)}` : ""}`,
      })),
    );
  }
}
