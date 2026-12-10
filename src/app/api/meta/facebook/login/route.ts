import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { canManage, requireUser } from "@/server/auth";
import { siteOrigin } from "@/server/origin";
import { metaEnv } from "@/server/meta/graph";
import { createOAuthState } from "@/server/meta/oauth";

export const dynamic = "force-dynamic";

/**
 * Start Facebook Login for Business: send the user to Facebook to pick a Page.
 * Scopes are the ones Orqad AI CRM's App Review covers: read the Page, manage its
 * metadata (needed to subscribe to lead webhooks) and read its leads.
 */
const SCOPES = ["pages_show_list", "pages_read_engagement", "pages_manage_metadata", "leads_retrieval", "business_management"];

export async function GET() {
  const session = await requireUser();
  if (!canManage(session.user.role)) return NextResponse.redirect(new URL("/integrations/connect/meta", await siteOrigin()));
  const { appId } = metaEnv();
  const origin = await siteOrigin();
  if (!appId) return NextResponse.json({ error: "Facebook signup is not switched on for Orqad AI CRM yet. Contact DevMate at management@devmatesolutions.com." }, { status: 500 });
  const state = await createOAuthState(session.org.id, session.user.id);
  const redirectUri = `${origin}/api/meta/facebook/callback`;
  const url = new URL("https://www.facebook.com/v21.0/dialog/oauth");
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", SCOPES.join(","));
  url.searchParams.set("state", state);
  url.searchParams.set("response_type", "code");
  const res = NextResponse.redirect(url);
  res.cookies.set("pm_meta_oauth", state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 600 });
  return res;
}
