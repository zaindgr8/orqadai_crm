import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, orgHasAccess } from "@/server/auth";
import { engageConfigured, engageUrl, signEngageToken } from "@/server/engage";
import { siteOrigin } from "@/server/origin";

export const dynamic = "force-dynamic";

/** "Engage" in the sidebar: opens Orqad AI Engage signed in as the same person and company. */
export async function GET(req: NextRequest) {
  const session = await getCurrentUser();
  if (!session) return NextResponse.redirect(new URL("/login", req.url));
  const { user, org } = session;
  if (!orgHasAccess(org)) return NextResponse.redirect(new URL("/pending", req.url));
  if (!engageConfigured()) return NextResponse.redirect(new URL("/dashboard?engage=off", req.url));

  const to = req.nextUrl.searchParams.get("to") ?? "/";
  const token = signEngageToken({
    v: 1, iss: "orqad-crm", aud: "engage",
    email: user.email, name: user.name, role: user.role,
    orgId: org.id, orgName: org.name, crmUrl: await siteOrigin(),
  });
  const url = new URL("/api/sso", engageUrl());
  url.searchParams.set("token", token);
  url.searchParams.set("to", to.startsWith("/") && !to.startsWith("//") ? to : "/");
  return NextResponse.redirect(url);
}
