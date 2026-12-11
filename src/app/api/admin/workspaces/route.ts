import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/engage/lib/tenant/api";
import { workspaceSummaries } from "@/engage/lib/tenant/onboarding";

export const dynamic = "force-dynamic";

// Every Engage workspace, for the platform admins' workspace switcher. Managed in /admin.
export async function GET() {
  const g = await requirePlatformAdmin();
  if ("response" in g) return g.response;
  return NextResponse.json(await workspaceSummaries());
}
