import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, getCurrentUser, orgHasAccess } from "@/server/auth";
import { targetLabel } from "@/server/ai/providers";

/** Assistant status and the user's recent conversations. */
export async function GET() {
  const session = await getCurrentUser();
  if (!session || (!orgHasAccess(session.org) && !session.user.isPlatformAdmin)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [[cfg], conversations] = await Promise.all([
    db.select({ provider: schema.aiSettings.provider, providerName: schema.aiSettings.providerName, model: schema.aiSettings.model }).from(schema.aiSettings).where(eq(schema.aiSettings.orgId, session.org.id)).limit(1),
    db
      .select({ id: schema.aiConversations.id, title: schema.aiConversations.title, updatedAt: schema.aiConversations.updatedAt })
      .from(schema.aiConversations)
      .where(eq(schema.aiConversations.userId, session.user.id))
      .orderBy(desc(schema.aiConversations.updatedAt))
      .limit(30),
  ]);
  return NextResponse.json({
    configured: !!cfg,
    provider: cfg ? targetLabel(cfg) : null,
    model: cfg?.model ?? null,
    canSetUp: canManage(session.user.role),
    conversations,
  });
}
