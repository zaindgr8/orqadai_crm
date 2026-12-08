import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

/**
 * Orqad AI Engage (WhatsApp, Instagram and AI voice calls) runs as its own app for now.
 * Both apps share ENGAGE_SECRET. Tokens are base64url(JSON) + "." + base64url(HMAC-SHA256),
 * valid for a minute: "aud: engage" opens Engage signed in, "aud: crm" lets Engage add leads.
 */
export const engageUrl = () => (process.env.ENGAGE_URL ?? "").replace(/\/$/, "");
export const engageConfigured = () => !!engageUrl() && (process.env.ENGAGE_SECRET ?? "").length >= 32;

const mac = (body: string) => createHmac("sha256", process.env.ENGAGE_SECRET!).update(body).digest("base64url");

export function signEngageToken(claims: Record<string, unknown>, ttlMs = 60_000) {
  const body = Buffer.from(JSON.stringify({ ...claims, jti: randomUUID(), exp: Date.now() + ttlMs })).toString("base64url");
  return `${body}.${mac(body)}`;
}

export function verifyEngageToken<T extends { aud: string; exp: number }>(token: string | null | undefined, aud: string): T | null {
  if (!token || !engageConfigured()) return null;
  const i = token.lastIndexOf(".");
  if (i < 1) return null;
  const body = token.slice(0, i);
  const a = Buffer.from(token.slice(i + 1));
  const b = Buffer.from(mac(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const c = JSON.parse(Buffer.from(body, "base64url").toString()) as T;
    return c.aud === aud && c.exp > Date.now() ? c : null;
  } catch {
    return null;
  }
}
