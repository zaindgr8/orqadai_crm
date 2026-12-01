import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "../db";
import { orgHasAccess } from "../auth";

export type McpSession = { user: schema.User; org: schema.Organization };
export type TokenSession = McpSession & { readOnly: boolean };

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** A new personal access token: shown once, stored only as a hash. */
export function newToken() {
  const token = `pm_pat_${randomBytes(24).toString("base64url")}`;
  return { token, hash: hashToken(token), prefix: token.slice(0, 14) };
}

/** Resolve "Authorization: Bearer pm_pat_…" to a signed-in user, or null. */
export async function authenticateBearer(header: string | null): Promise<TokenSession | null> {
  const token = header?.match(/^Bearer\s+(pm_pat_[A-Za-z0-9_-]{20,})$/)?.[1];
  if (!token) return null;
  const [row] = await db
    .select({ token: schema.apiTokens, user: schema.users, org: schema.organizations })
    .from(schema.apiTokens)
    .innerJoin(schema.users, eq(schema.users.id, schema.apiTokens.userId))
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.apiTokens.orgId))
    .where(and(eq(schema.apiTokens.tokenHash, hashToken(token)), isNull(schema.apiTokens.revokedAt)))
    .limit(1);
  if (!row || !row.user.isActive || row.user.orgId !== row.org.id || !orgHasAccess(row.org)) return null;
  // Record use at most once a minute.
  if (!row.token.lastUsedAt || Date.now() - row.token.lastUsedAt.getTime() > 60_000) {
    await db.update(schema.apiTokens).set({ lastUsedAt: new Date() }).where(eq(schema.apiTokens.id, row.token.id));
  }
  return { user: row.user, org: row.org, readOnly: row.token.readOnly };
}
