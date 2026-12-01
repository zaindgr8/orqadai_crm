import { NextResponse, type NextRequest } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { getCurrentUser, orgHasAccess } from "@/server/auth";
import { toDisplay } from "@/server/ai/agent";

async function own(id: string) {
  const session = await getCurrentUser();
  if (!session || (!orgHasAccess(session.org) && !session.user.isPlatformAdmin)) return null;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [c] = await db
    .select()
    .from(schema.aiConversations)
    .where(and(eq(schema.aiConversations.id, id), eq(schema.aiConversations.userId, session.user.id)))
    .limit(1);
  return c ?? null;
}

export async function GET(_: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const c = await own((await ctx.params).id);
  if (!c) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const rows = await db.select().from(schema.aiMessages).where(eq(schema.aiMessages.conversationId, c.id)).orderBy(asc(schema.aiMessages.createdAt));
  return NextResponse.json({ id: c.id, title: c.title, items: toDisplay(rows) });
}

export async function DELETE(_: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const c = await own((await ctx.params).id);
  if (!c) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await db.delete(schema.aiConversations).where(eq(schema.aiConversations.id, c.id));
  return NextResponse.json({ ok: true });
}
