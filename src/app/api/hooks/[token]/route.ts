import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { findConnection, logFailure, logTest, receiveLead } from "@/server/inbound/receive";
import { parseGoogleAds, parseWebhook, type GoogleAdsLead } from "@/server/inbound/parse";

/**
 * Per-company webhook: POST /api/hooks/<token>
 * Accepts JSON or form data in most shapes (website forms, portals, Make, n8n, Zapier),
 * and Google Ads lead form extensions when the connection is a Google Ads one.
 */
type Ctx = { params: Promise<{ token: string }> };

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function readBody(req: NextRequest): Promise<unknown> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data")) {
    const fd = await req.formData();
    const o: Record<string, string> = {};
    for (const [k, v] of fd) if (typeof v === "string") o[k] = v;
    return o;
  }
  const text = await req.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const { token } = await ctx.params;
  const row = await findConnection(token);
  if (!row || row.c.kind === "lead_email") return NextResponse.json({ error: "Unknown webhook address." }, { status: 404 });
  const c = row.c;
  if (!c.active) return NextResponse.json({ error: "This webhook is switched off in Orqad AI CRM." }, { status: 410 });

  const body = await readBody(req);
  if (!body || typeof body !== "object") {
    await logFailure(c, "Received data that isn't JSON or a form");
    return NextResponse.json({ error: "Send JSON or form data." }, { status: 400 });
  }

  if (c.kind === "google_ads") {
    const g = body as GoogleAdsLead;
    if (!c.secret || !g.google_key || !same(String(g.google_key), c.secret)) {
      await logFailure(c, "Google Ads sent the wrong key. Copy the key from Orqad AI CRM into the lead form again.");
      return NextResponse.json({ error: "Wrong key." }, { status: 401 });
    }
    if (g.is_test) {
      await logTest(c, "Google Ads test lead received ✓ Your lead form is connected.");
      return NextResponse.json({ ok: true, test: true });
    }
    const lead = parseGoogleAds(g);
    if ("error" in lead) {
      await logFailure(c, lead.error, JSON.stringify(body).slice(0, 1500));
      return NextResponse.json({ error: lead.error }, { status: 422 });
    }
    const r = await receiveLead(c, lead);
    return NextResponse.json({ ok: true, lead_id: r.leadId, duplicate: r.duplicate });
  }

  const lead = parseWebhook(body, c.source);
  if ("error" in lead) {
    await logFailure(c, lead.error, JSON.stringify(body).slice(0, 1500));
    return NextResponse.json({ error: lead.error }, { status: 422 });
  }
  const r = await receiveLead(c, lead);
  return NextResponse.json({ ok: true, lead_id: r.leadId, duplicate: r.duplicate }, { status: r.duplicate ? 200 : 201 });
}

/** Some tools check the address before saving it. */
export async function GET(_: NextRequest, ctx: Ctx) {
  const row = await findConnection((await ctx.params).token);
  if (!row || row.c.kind === "lead_email") return NextResponse.json({ error: "Unknown webhook address." }, { status: 404 });
  return NextResponse.json({ ok: true, message: "Orqad AI CRM webhook is ready. Send leads with POST." });
}
