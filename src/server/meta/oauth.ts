import "server-only";
import { randomBytes } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";

/**
 * Short-lived signed state for the Facebook login dialog, carried in an
 * httpOnly cookie so the callback can prove the login started here.
 */
function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(s);
}

export async function createOAuthState(orgId: string, userId: string): Promise<string> {
  return new SignJWT({ oid: orgId, uid: userId, nonce: randomBytes(8).toString("hex") })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(secret());
}

export async function verifyOAuthState(token: string): Promise<{ orgId: string; userId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (typeof payload.oid !== "string" || typeof payload.uid !== "string") return null;
    return { orgId: payload.oid, userId: payload.uid };
  } catch {
    return null;
  }
}
