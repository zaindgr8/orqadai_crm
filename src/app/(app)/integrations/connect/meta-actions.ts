"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { encryptSecret } from "@/server/ai/crypto";
import { decryptMetaToken, getMetaConnection, logMetaEvent } from "@/server/meta/connections";
import { getUserPages, MetaError, subscribePage } from "@/server/meta/graph";

export type MetaActionState = { error?: string; ok?: string } | undefined;

/** Pages on the Facebook login, for the picker shown after OAuth. */
export async function listFacebookPages(): Promise<{ id: string; name: string }[] | null> {
  const s = await requireUser();
  if (!canManage(s.user.role)) return null;
  const pending = await getMetaConnection(s.org.id, "facebook_page", "pending");
  if (!pending) return null;
  try {
    const pages = await getUserPages(decryptMetaToken(pending));
    return pages.map((p) => ({ id: p.id, name: p.name }));
  } catch {
    return null;
  }
}

/** Pick a Page: save its Page token, subscribe it to lead webhooks and mark it connected. */
export async function pickFacebookPageAction(_: MetaActionState, formData: FormData): Promise<MetaActionState> {
  const s = await requireUser();
  if (!canManage(s.user.role)) return { error: "Only owners and managers can connect a Page." };
  const pageId = String(formData.get("pageId") ?? "").trim();
  if (!pageId) return { error: "Pick a Page first." };
  const pending = await getMetaConnection(s.org.id, "facebook_page", "pending");
  if (!pending) return { error: "Sign in with Facebook first." };
  let page: { id: string; name: string; access_token: string } | undefined;
  try {
    const pages = await getUserPages(decryptMetaToken(pending));
    page = pages.find((p) => p.id === pageId);
  } catch (e) {
    return { error: e instanceof MetaError ? e.message : "Facebook could not list your Pages." };
  }
  if (!page) return { error: "That Page is not on this Facebook login." };
  try {
    await subscribePage(page.id, page.access_token);
  } catch (e) {
    return { error: `Page found, but the lead webhook could not be subscribed: ${e instanceof MetaError ? e.message : "unknown error"}` };
  }
  await db.delete(schema.metaConnections).where(and(eq(schema.metaConnections.orgId, s.org.id), eq(schema.metaConnections.kind, "facebook_page"), eq(schema.metaConnections.externalId, "pending")));
  const values = {
    orgId: s.org.id,
    kind: "facebook_page" as const,
    name: page.name,
    externalId: page.id,
    encryptedToken: encryptSecret(page.access_token),
    hint: page.access_token.slice(-4),
    status: "connected" as const,
    webhookSubscribed: true,
    connectedById: s.user.id,
    updatedAt: new Date(),
  };
  const [row] = await db
    .insert(schema.metaConnections)
    .values(values)
    .onConflictDoUpdate({ target: [schema.metaConnections.orgId, schema.metaConnections.kind, schema.metaConnections.externalId], set: values })
    .returning({ id: schema.metaConnections.id });
  await logMetaEvent(row.id, s.org.id, "connected", `Facebook Page connected: ${page.name}`);
  revalidatePath("/integrations/connect/meta", "page");
  revalidatePath("/integrations", "layout");
  return { ok: `${page.name} is connected. New lead form submissions will arrive in Orqad AI CRM.` };
}

/** Remove a Meta connection (Page or WhatsApp). The org can connect again any time. */
export async function disconnectMetaAction(kind: "facebook_page" | "whatsapp") {
  const s = await requireUser();
  if (!canManage(s.user.role)) return;
  await db.delete(schema.metaConnections).where(and(eq(schema.metaConnections.orgId, s.org.id), eq(schema.metaConnections.kind, kind)));
  revalidatePath("/integrations/connect/meta", "page");
  revalidatePath("/integrations/connect/whatsapp", "page");
  revalidatePath("/integrations", "layout");
}
