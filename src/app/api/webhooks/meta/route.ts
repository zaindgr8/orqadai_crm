import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { ingestLead } from "@/server/leads/core";
import { decryptMetaToken, logMetaEvent } from "@/server/meta/connections";
import { fetchLeadgen, mapLeadFields, metaEnv, verifyMetaSignature } from "@/server/meta/graph";
import { storeInboundWhatsApp } from "@/server/meta/whatsapp";

export const dynamic = "force-dynamic";

/**
 * Meta webhook for Orqad AI CRM.
 * GET verifies the subscription (hub.challenge). POST receives Page leadgen
 * events and WhatsApp messages. The signature is checked with META_APP_SECRET.
 * Set the same verify token in the Meta app dashboard: META_WEBHOOK_VERIFY_TOKEN.
 */

export async function GET(req: Request) {
  const { verifyToken } = metaEnv();
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (mode === "subscribe" && verifyToken && token === verifyToken && challenge) {
    return new Response(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Verification failed." }, { status: 403 });
}

type WebhookEntry = {
  id?: string;
  time?: number;
  changes?: { field?: string; value?: Record<string, unknown> }[];
};

type WebhookBody = { object?: string; entry?: WebhookEntry[] };

async function handleLeadgen(pageId: string, value: Record<string, unknown>) {
  const leadgenId = typeof value.leadgen_id === "string" ? value.leadgen_id : null;
  if (!leadgenId) return;
  // The page id alone does not say which org it belongs to: look it up.
  const [row] = await db
    .select()
    .from(schema.metaConnections)
    .where(and(eq(schema.metaConnections.kind, "facebook_page"), eq(schema.metaConnections.externalId, pageId), eq(schema.metaConnections.status, "connected")))
    .limit(1);
  if (!row) return;
  const orgId = row.orgId;
  try {
    const lead = await fetchLeadgen(leadgenId, decryptMetaToken(row));
    const mapped = mapLeadFields(lead);
    const fields = new Map((lead.field_data ?? []).map((f) => [f.name.toLowerCase(), f.values?.[0] ?? ""]));
    const area = fields.get("area") || fields.get("location") || fields.get("preferred_area") || null;
    const propertyType = fields.get("property_type") || null;
    const bedrooms = fields.get("bedrooms") ? Number(fields.get("bedrooms")) || null : null;
    const budget = fields.get("budget") || fields.get("budget_max") || fields.get("max_budget");
    const budgetMax = budget ? Number(String(budget).replace(/[^0-9]/g, "")) || null : null;
    const purposeRaw = (fields.get("looking_to") || fields.get("purpose") || "buy").toLowerCase();
    const purpose = purposeRaw === "rent" || purposeRaw === "sell" || purposeRaw === "let" ? (purposeRaw as "rent" | "sell" | "let") : "buy";
    const result = await ingestLead(db, orgId, {
      name: mapped.name,
      phone: mapped.phone,
      email: mapped.email,
      source: "meta",
      purpose,
      propertyType,
      area,
      bedrooms,
      budgetMax,
      message: mapped.message,
      externalRef: leadgenId,
    });
    await logMetaEvent(row.id, orgId, result.duplicate ? "duplicate" : "lead", result.duplicate ? `${mapped.name}: repeat Facebook enquiry added to the open lead` : `New Facebook lead: ${mapped.name}`, { leadId: result.leadId });
  } catch (e) {
    await logMetaEvent(row.id, orgId, "failed", `Facebook lead ${leadgenId} could not be read: ${e instanceof Error ? e.message : "unknown error"}`, { detail: String(e) });
  }
}

async function handleWhatsAppChange(value: Record<string, unknown>) {
  const metadata = value.metadata as { phone_number_id?: string; display_phone_number?: string } | undefined;
  const phoneNumberId = metadata?.phone_number_id;
  if (!phoneNumberId) return;
  const [row] = await db
    .select()
    .from(schema.metaConnections)
    .where(and(eq(schema.metaConnections.kind, "whatsapp"), eq(schema.metaConnections.externalId, phoneNumberId), eq(schema.metaConnections.status, "connected")))
    .limit(1);
  if (!row) return;
  const messages = value.messages as { id?: string; from?: string; timestamp?: string; type?: string; text?: { body?: string }; image?: { caption?: string }; video?: { caption?: string }; document?: { caption?: string } }[] | undefined;
  for (const m of messages ?? []) {
    if (!m.from) continue;
    const body = m.text?.body ?? m.image?.caption ?? m.video?.caption ?? m.document?.caption ?? null;
    const stored = await storeInboundWhatsApp(row, m.id ?? null, m.from, body, m.type ?? "text", value);
    await logMetaEvent(row.id, row.orgId, "message", stored?.leadId ? `WhatsApp message from a lead` : `WhatsApp message from +${m.from}`, { leadId: stored?.leadId ?? null });
  }
  const statuses = value.statuses as { id?: string; status?: string }[] | undefined;
  for (const s of statuses ?? []) {
    if (!s.id || !s.status) continue;
    const mapped = s.status === "sent" || s.status === "delivered" || s.status === "read" || s.status === "failed" ? s.status : null;
    if (!mapped) continue;
    await db
      .update(schema.whatsappMessages)
      .set({ status: mapped })
      .where(and(eq(schema.whatsappMessages.waMessageId, s.id), eq(schema.whatsappMessages.orgId, row.orgId)));
  }
}

export async function POST(req: Request) {
  const { appSecret } = metaEnv();
  const raw = await req.text();
  if (!appSecret) return NextResponse.json({ error: "META_APP_SECRET is not set." }, { status: 500 });
  if (!verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"), appSecret)) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }
  let body: WebhookBody;
  try {
    body = JSON.parse(raw) as WebhookBody;
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = (change.value ?? {}) as Record<string, unknown>;
      try {
        if (body.object === "page" && change.field === "leadgen") {
          await handleLeadgen(String(entry.id ?? value.page_id ?? ""), value);
        } else if (body.object === "whatsapp_business_account" && change.field === "messages") {
          await handleWhatsAppChange(value);
        }
      } catch (e) {
        console.error("Meta webhook change failed", e);
      }
    }
  }
  return NextResponse.json({ received: true });
}
