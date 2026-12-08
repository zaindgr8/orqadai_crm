import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/server/db";
import { ingestLead } from "@/server/leads/core";
import { verifyEngageToken } from "@/server/engage";

export const dynamic = "force-dynamic";

/**
 * New WhatsApp chats, Instagram DMs and voice-call contacts from Orqad AI Engage.
 * Engage signs each request with ENGAGE_SECRET for one company (orgId); de-duplication,
 * scoring and rotation happen in ingestLead like any other lead source.
 */
const SOURCES = new Set(["whatsapp", "instagram", "other"]);
type EngageLead = { name?: string; phone?: string; email?: string; source?: string; message?: string; externalRef?: string };

export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  const claims = verifyEngageToken<{ aud: string; exp: number; orgId: string }>(auth.replace(/^Bearer\s+/i, ""), "crm");
  if (!claims?.orgId) return NextResponse.json({ error: "Not signed by Orqad AI Engage." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { leads?: EngageLead[] } | EngageLead | null;
  const leads = (body && "leads" in body && Array.isArray(body.leads) ? body.leads : body ? [body as EngageLead] : []).slice(0, 100);
  const results = [];
  for (const l of leads) {
    const name = String(l.name ?? "").trim().slice(0, 120);
    if (!name || (!l.phone && !l.email)) continue;
    try {
      const r = await ingestLead(db, claims.orgId, {
        name,
        phone: l.phone ?? null,
        email: l.email ?? null,
        source: SOURCES.has(l.source ?? "") ? (l.source as "whatsapp" | "instagram" | "other") : "other",
        message: l.message?.slice(0, 2000) ?? null,
        externalRef: l.externalRef?.slice(0, 200) ?? null,
      });
      results.push({ lead_id: r.leadId, duplicate: r.duplicate });
    } catch (e) {
      console.error("[engage] lead failed", e instanceof Error ? e.message : e);
    }
  }
  return NextResponse.json({ ok: true, received: leads.length, saved: results.length, results });
}
