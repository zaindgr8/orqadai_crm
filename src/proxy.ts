import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

/**
 * Engage's API (WhatsApp, Instagram, voice calls, listings) needs a signed-in Orqad AI session.
 * The routes check the person and their company themselves; this turns away requests with no
 * valid session before they reach them, as Engage's own proxy did.
 * Public on purpose: webhooks (each verifies its sender), the Chrome extension (its own pairing
 * token), portal XML feeds (token in the URL) and crons (CRON_SECRET).
 */
const PUBLIC = ["/api/webhooks/", "/api/ext/", "/api/proptech/cron", "/api/billing/reconcile"];

async function signedIn(req: NextRequest) {
  const token = req.cookies.get("pm_session")?.value;
  const secret = process.env.SESSION_SECRET;
  if (!token || !secret) return false;
  try {
    await jwtVerify(token, new TextEncoder().encode(secret));
    return true;
  } catch {
    return false;
  }
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next();
  if (!(await signedIn(req))) return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/api/whatsapp/:path*", "/api/whatsapp-cloud/:path*", "/api/instagram/:path*", "/api/voice/:path*",
    "/api/proptech/:path*", "/api/onboarding/:path*", "/api/workspace/:path*", "/api/me", "/api/overview",
    "/api/billing/:path*", "/api/admin/:path*",
  ],
};
