import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db, schema } from "@/server/db";
import { siteOrigin } from "@/server/origin";
import { encryptSecret } from "@/server/ai/crypto";
import { exchangeCode, exchangeForLongLived, metaEnv, MetaError } from "@/server/meta/graph";
import { verifyOAuthState } from "@/server/meta/oauth";

export const dynamic = "force-dynamic";

/**
 * Facebook sends the user back here with a code. Exchange it for a long-lived
 * user token and store it as a pending connection, so the connect page can list
 * the user's Pages and let them pick one. The token is encrypted at rest.
 */
export async function GET(req: Request) {
  const origin = await siteOrigin();
  const fail = (reason: string) => NextResponse.redirect(new URL(`/integrations/connect/meta?error=${encodeURIComponent(reason)}`, origin));
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieState = (await cookies()).get("pm_meta_oauth")?.value;
  if (!code || !state || !cookieState || state !== cookieState) return fail("Facebook login was cancelled or could not be verified. Try again.");
  const verified = await verifyOAuthState(state);
  if (!verified) return fail("Facebook login expired. Try again.");
  const { appId, appSecret } = metaEnv();
  if (!appId || !appSecret) return fail("Facebook signup is not switched on for Orqad AI CRM yet. Contact DevMate at management@devmatesolutions.com.");
  try {
    const redirectUri = `${origin}/api/meta/facebook/callback`;
    const short = await exchangeCode(code, appId, appSecret, redirectUri);
    const long = await exchangeForLongLived(short.access_token, appId, appSecret);
    const token = long.access_token;
    const values = {
      orgId: verified.orgId,
      kind: "facebook_page" as const,
      name: "Facebook login",
      externalId: "pending",
      encryptedToken: encryptSecret(token),
      hint: token.slice(-4),
      status: "pending" as const,
      webhookSubscribed: false,
      connectedById: verified.userId,
      updatedAt: new Date(),
    };
    await db
      .insert(schema.metaConnections)
      .values(values)
      .onConflictDoUpdate({ target: [schema.metaConnections.orgId, schema.metaConnections.kind, schema.metaConnections.externalId], set: values });
    const res = NextResponse.redirect(new URL("/integrations/connect/meta?setup=1", origin));
    res.cookies.delete("pm_meta_oauth");
    return res;
  } catch (e) {
    const message = e instanceof MetaError ? e.message : "Facebook login failed.";
    return fail(message);
  }
}
