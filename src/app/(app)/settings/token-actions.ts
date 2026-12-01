"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth";
import { newToken } from "@/server/mcp/auth";

export type TokenState = { error?: string; token?: string } | undefined;

/** Create a personal token for the AI assistant. The full token is returned once. */
export async function createTokenAction(_: TokenState, formData: FormData): Promise<TokenState> {
  const session = await requireUser();
  const name = z.string().trim().min(1).max(60).safeParse(formData.get("name"));
  if (!name.success) return { error: "Give the token a name, e.g. “Claude on my laptop”." };
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.apiTokens)
    .where(and(eq(schema.apiTokens.userId, session.user.id), isNull(schema.apiTokens.revokedAt)));
  if (n >= 10) return { error: "You have 10 active tokens. Turn one off first." };
  const t = newToken();
  const readOnly = formData.get("access") === "read";
  await db.insert(schema.apiTokens).values({ orgId: session.org.id, userId: session.user.id, name: name.data, tokenHash: t.hash, prefix: t.prefix, readOnly });
  revalidatePath("/settings");
  return { token: t.token };
}

export async function revokeTokenAction(tokenId: string) {
  const session = await requireUser();
  await db
    .update(schema.apiTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.apiTokens.id, tokenId), eq(schema.apiTokens.userId, session.user.id)));
  revalidatePath("/settings");
}
