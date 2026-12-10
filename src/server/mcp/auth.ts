import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "../db";
import { orgHasAccess } from "../auth";
import { teamOf, type Session } from "../team";

export type McpSession = Session;
export type TokenSession = McpSession & { readOnly: boolean };

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** A new personal access token: shown once, stored only as a hash. */
export function newToken() {
  const token = `pm_pat_${randomBytes(24).toString("base64url")}`;
  return { token, hash: hashToken(token), prefix: token.slice(0, 14) };
}

/** Pull a pm_pat_ token out of a header value, forgiving spacing, quotes and "bearer" case. */
export function extractToken(header: string | null | undefined) {
  const v = header?.trim().replace(/^bearer\s+/i, "").trim().replace(/^["']|["']$/g, "");
  return v && /^pm_pat_[A-Za-z0-9_-]{20,}$/.test(v) ? v : null;
}

/** Why a token was refused, in words an AI client or developer can act on. */
export function tokenProblem(header: string | null | undefined) {
  if (!header?.trim()) return "No token was sent. Send it as the header 'Authorization: Bearer pm_pat_…'.";
  if (!extractToken(header)) return "The header doesn't contain a Orqad AI CRM token. It should be 'Authorization: Bearer pm_pat_…' with the whole token and nothing else.";
  return "This token isn't recognised: it may be mistyped, cut short or turned off. Create a new one in Orqad AI CRM → Settings → Connect outside AI apps.";
}

/** Resolve "Authorization: Bearer pm_pat_…" to a signed-in user, or null. */
export async function authenticateBearer(header: string | null): Promise<TokenSession | null> {
  const token = extractToken(header);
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
  return { user: row.user, org: row.org, team: await teamOf(row.user), readOnly: row.token.readOnly };
}
