"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { newConnectionToken } from "@/server/inbound/receive";

/** The website form's address: one per company, made the first time someone asks for it. */
export async function createWebsiteFormAction(): Promise<{ error?: string }> {
  const { user, org } = await requireUser();
  if (!canManage(user.role) && !user.isPlatformAdmin) return { error: "Only owners and managers can set this up." };
  const LC = schema.leadConnections;
  const [existing] = await db
    .select({ id: LC.id })
    .from(LC)
    .where(and(eq(LC.orgId, org.id), eq(LC.kind, "webhook"), eq(LC.source, "website")))
    .limit(1);
  if (!existing) {
    await db.insert(LC).values({ orgId: org.id, kind: "webhook", name: "Website form", source: "website", token: newConnectionToken("webhook", org.slug), createdById: user.id });
  }
  revalidatePath("/start");
  revalidatePath("/integrations/webhooks");
  return {};
}
