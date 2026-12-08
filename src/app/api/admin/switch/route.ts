import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_WORKSPACE_COOKIE } from "@/engage/lib/auth/current";
import { body, fail, requirePlatformAdmin, sameOrigin } from "@/engage/lib/tenant/api";
import { getWorkspace } from "@/engage/lib/tenant/workspaces";

export const dynamic = "force-dynamic";

// Platform admins can open any workspace to set it up or help a client; they act as its owner.
export async function POST(req: NextRequest) {
  const g = await requirePlatformAdmin();
  if ("response" in g) return g.response;
  if (!sameOrigin(req)) return fail("Bad origin", 403);
  const { workspaceId } = await body<{ workspaceId: string }>(req);
  const ws = workspaceId ? await getWorkspace(String(workspaceId)) : null;
  if (!ws) return fail("Workspace not found.", 404);
  const res = NextResponse.json({ ok: true, workspace: { id: ws.id, name: ws.name } });
  res.cookies.set(ADMIN_WORKSPACE_COOKIE, ws.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 8 });
  return res;
}
