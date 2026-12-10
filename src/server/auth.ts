import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { jwtVerify, SignJWT } from "jose";
import { and, eq } from "drizzle-orm";
import { db, schema } from "./db";
import { teamOf } from "./team";

const COOKIE = "pm_session";
const MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(s);
}

export async function createSession(userId: string, orgId: string) {
  const token = await new SignJWT({ oid: orgId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

/** The signed-in user for this request, or null. Cached per request. */
export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.sub || typeof payload.oid !== "string") return null;
    const [row] = await db
      .select({ user: schema.users, org: schema.organizations })
      .from(schema.users)
      .innerJoin(schema.organizations, eq(schema.organizations.id, schema.users.orgId))
      .where(
        and(
          eq(schema.users.id, payload.sub),
          eq(schema.users.orgId, payload.oid),
          eq(schema.users.isActive, true),
        ),
      )
      .limit(1);
    return row ? { ...row, team: await teamOf(row.user) } : null;
  } catch {
    return null;
  }
});

/** Whether a company may use Orqad AI CRM right now (approved, not suspended, not expired). */
export function orgHasAccess(org: schema.Organization, now = new Date()) {
  return org.status === "active" && (!org.accessUntil || org.accessUntil > now);
}

/** Signed-in user of a company with access. Others go to /login or /pending. */
export async function requireUser() {
  const session = await getCurrentUser();
  if (!session) redirect("/login");
  if (!orgHasAccess(session.org) && !session.user.isPlatformAdmin) redirect("/pending");
  return session;
}

/** Devmate staff only: the /admin panel. */
export async function requirePlatformAdmin() {
  const session = await getCurrentUser();
  if (!session) redirect("/login");
  if (!session.user.isPlatformAdmin) redirect("/dashboard");
  return session;
}

export function canManage(role: schema.User["role"]) {
  return role === "owner" || role === "manager";
}
