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

/** Any website may post here (the token is the secret), so browsers get CORS headers. */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, GET, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: CORS });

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

/** A plain HTML form in a browser: send the visitor to a thank-you page instead of showing JSON. */
function browserForm(req: NextRequest) {
  const type = req.headers.get("content-type") ?? "";
  return (type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data")) && (req.headers.get("accept") ?? "").includes("text/html");
}

function thanks(req: NextRequest, redirect: unknown) {
  let to = new URL("/thanks", req.nextUrl.origin);
  if (typeof redirect === "string") {
    try {
      const u = new URL(redirect);
      if (u.protocol === "https:" || u.protocol === "http:") to = u;
    } catch {
      /* not a full address: use ours */
    }
  }
  return NextResponse.redirect(to, 303);
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const { token } = await ctx.params;
  const row = await findConnection(token);
  if (!row || row.c.kind === "lead_email") return json({ error: "Unknown webhook address." }, 404);
  const c = row.c;
  if (!c.active) return json({ error: "This webhook is switched off in Orqad AI CRM." }, 410);

  const body = await readBody(req);
  if (!body || typeof body !== "object") {
    await logFailure(c, "Received data that isn't JSON or a form");
    return json({ error: "Send JSON or form data." }, 400);
  }
  // Form helpers: "_gotcha" is a spam trap people can't see (bots fill it in), "_redirect" is the thank-you page.
  const fields = body as Record<string, unknown>;
  const toBrowser = browserForm(req);
  const redirect = fields._redirect;
  if (typeof fields._gotcha === "string" && fields._gotcha.trim()) return toBrowser ? thanks(req, redirect) : json({ ok: true });
  const clean = Array.isArray(body) ? body : Object.fromEntries(Object.entries(fields).filter(([k]) => !k.startsWith("_")));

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

  const lead = parseWebhook(clean, c.source);
  if ("error" in lead) {
    await logFailure(c, lead.error, JSON.stringify(clean).slice(0, 1500));
    return json({ error: lead.error }, 422);
  }
  const r = await receiveLead(c, lead);
  if (toBrowser) return thanks(req, redirect);
  return json({ ok: true, lead_id: r.leadId, duplicate: r.duplicate }, r.duplicate ? 200 : 201);
}

/** Some tools check the address before saving it. */
export async function GET(_: NextRequest, ctx: Ctx) {
  const row = await findConnection((await ctx.params).token);
  if (!row || row.c.kind === "lead_email") return NextResponse.json({ error: "Unknown webhook address." }, { status: 404 });
  return NextResponse.json({ ok: true, message: "Orqad AI CRM webhook is ready. Send leads with POST." });
}
