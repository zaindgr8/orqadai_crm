import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/server/db";
import { canManage } from "@/server/auth";
import { ingestLead } from "@/server/leads/core";
import { authenticateApi, handleRest } from "@/server/api/rest";
import { LeadBody } from "@/server/api/lead-body";

/**
 * POST /api/v1/leads: add a lead from a website form, portal, ad platform or automation tool.
 * GET  /api/v1/leads: list and search leads (see /api/v1/openapi.json).
 *
 * Send the company API key (pm_live_…) or a personal token (pm_pat_…)
 * as "Authorization: Bearer …" or "x-api-key: …".
 */
export async function POST(request: Request) {
  // Leads keep arriving even if the company's plan has lapsed, so none are lost.
  const session = await authenticateApi(request, { allowInactive: true });
  if (!session) {
    const sent = request.headers.get("x-api-key") || request.headers.get("authorization");
    return NextResponse.json({ error: sent ? "invalid api key" : "missing x-api-key header" }, { status: 401 });
  }
  if (session.readOnly) return NextResponse.json({ error: "This token is read-only, so it can't add leads." }, { status: 403 });

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "body must be JSON" }, { status: 400 });
  }
  const parsed = LeadBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid lead", issues: z.treeifyError(parsed.error) }, { status: 422 });
  }
  // A personal token of an agent keeps the lead with that agent.
  const assignedToId = session.via === "token" && !canManage(session.user.role) ? session.user.id : undefined;
  const result = await ingestLead(db, session.org.id, { ...parsed.data, ...(assignedToId ? { assignedToId } : {}) }, session.via === "token" ? session.user.id : undefined);
  return NextResponse.json(result, { status: result.duplicate ? 200 : 201 });
}

export async function GET(request: Request) {
  return handleRest(request, ["leads"]);
}
