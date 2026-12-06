import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "../db";
import { normalizePhone } from "../leads/core";
import { decryptMetaToken, findOpenLeadByPhone, getMetaConnection } from "./connections";
import { MetaError, sendWhatsAppText } from "./graph";

/**
 * Send a WhatsApp message from the org's connected number and store it.
 * Text messages only work inside the 24-hour customer-service window after the
 * lead's last message; outside it Meta rejects the send and the error is returned.
 */
export async function sendWhatsAppMessage(
  orgId: string,
  userId: string,
  leadId: string,
  body: string,
): Promise<{ ok: true; messageId: string } | { ok: false; error: string }> {
  const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, leadId)).limit(1);
  if (!lead || lead.orgId !== orgId) return { ok: false, error: "Lead not found." };
  if (!lead.phone) return { ok: false, error: "This lead has no phone number." };
  const connection = await getMetaConnection(orgId, "whatsapp", "connected");
  if (!connection) return { ok: false, error: "WhatsApp is not connected. Connect it in Integrations first." };
  const text = body.trim();
  if (!text) return { ok: false, error: "Write a message first." };
  if (text.length > 4000) return { ok: false, error: "WhatsApp messages are limited to 4000 characters." };
  const to = `+${lead.phone}`;
  let sent: { messages: { id: string }[] };
  try {
    sent = await sendWhatsAppText(connection.externalId, decryptMetaToken(connection), to, text);
  } catch (e) {
    if (e instanceof MetaError) return { ok: false, error: e.message };
    return { ok: false, error: "WhatsApp send failed. Try again." };
  }
  const waMessageId = sent.messages?.[0]?.id ?? null;
  await db.insert(schema.whatsappMessages).values({
    orgId,
    connectionId: connection.id,
    leadId: lead.id,
    direction: "out",
    waMessageId,
    phone: lead.phone,
    body: text,
    type: "text",
    status: "sent",
  });
  await db.insert(schema.activities).values({
    orgId,
    leadId: lead.id,
    userId,
    type: "whatsapp",
    body: text,
    meta: { direction: "out", waMessageId },
  });
  await db.update(schema.leads).set({ lastActivityAt: new Date() }).where(eq(schema.leads.id, lead.id));
  return { ok: true, messageId: waMessageId ?? "" };
}

/** Store an inbound WhatsApp message and log it on the matching lead, if any. */
export async function storeInboundWhatsApp(
  connection: schema.MetaConnection,
  waMessageId: string | null,
  from: string,
  body: string | null,
  type: string,
  raw: Record<string, unknown>,
) {
  const phone = normalizePhone(from);
  if (!phone) return null;
  const matched = await findOpenLeadByPhone(connection.orgId, phone);
  const [row] = await db
    .insert(schema.whatsappMessages)
    .values({
      orgId: connection.orgId,
      connectionId: connection.id,
      leadId: matched?.id ?? null,
      direction: "in",
      waMessageId,
      phone,
      body,
      type,
      status: "delivered",
      raw,
    })
    .returning({ id: schema.whatsappMessages.id });
  if (matched && body) {
    await db.insert(schema.activities).values({
      orgId: connection.orgId,
      leadId: matched.id,
      userId: null,
      type: "whatsapp",
      body,
      meta: { direction: "in", waMessageId },
    });
    await db.update(schema.leads).set({ lastActivityAt: new Date() }).where(eq(schema.leads.id, matched.id));
  }
  return { id: row.id, leadId: matched?.id ?? null };
}
