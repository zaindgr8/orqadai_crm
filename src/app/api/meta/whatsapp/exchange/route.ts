import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { canManage, getCurrentUser, orgHasAccess } from "@/server/auth";
import { encryptSecret } from "@/server/ai/crypto";
import { logMetaEvent } from "@/server/meta/connections";
import {
  exchangeCode,
  exchangeForLongLived,
  getOwnedWabas,
  getUserBusinesses,
  getWabaPhoneNumbers,
  metaEnv,
  MetaError,
  registerPhoneNumber,
  subscribeWaba,
  wabaFromToken,
} from "@/server/meta/graph";
import { and, eq, ne } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * Finish WhatsApp Embedded Signup: exchange the code from the Facebook SDK for
 * a long-lived token, find the WhatsApp Business Account and number, subscribe
 * the number to webhooks and store the connection. The token is encrypted at rest.
 */
const bodySchema = z.object({
  code: z.string().min(1),
  wabaId: z.string().optional(),
  phoneNumberId: z.string().optional(),
});

export async function POST(req: Request) {
  const session = await getCurrentUser();
  if (!session || !orgHasAccess(session.org) || !canManage(session.user.role)) {
    return NextResponse.json({ error: "Sign in as an owner or manager first." }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Missing signup code." }, { status: 400 });
  const { appId, appSecret } = metaEnv();
  if (!appId || !appSecret) return NextResponse.json({ error: "WhatsApp signup is not switched on for Orqad AI CRM yet. Contact DevMate at management@devmatesolutions.com." }, { status: 500 });
  try {
    const short = await exchangeCode(parsed.data.code, appId, appSecret);
    const long = await exchangeForLongLived(short.access_token, appId, appSecret);
    const token = long.access_token;
    let wabaId = parsed.data.wabaId ?? null;
    let phoneNumberId = parsed.data.phoneNumberId ?? null;
    let displayNumber: string | null = null;
    let displayName: string | null = null;
    if (!wabaId) wabaId = await wabaFromToken(token, appId, appSecret);
    if (!wabaId) {
      const businesses = await getUserBusinesses(token);
      const business = businesses[0];
      if (!business) throw new MetaError("No business found on this Facebook login. Use the business that owns the WhatsApp number.");
      const wabas = await getOwnedWabas(business.id, token);
      const waba = wabas[0];
      if (!waba) throw new MetaError("No WhatsApp Business Account found. Finish the WhatsApp setup in Meta first.");
      wabaId = waba.id;
      displayName = waba.name;
    }
    if (!phoneNumberId) {
      const numbers = await getWabaPhoneNumbers(wabaId, token);
      const number = numbers[0];
      if (!number) throw new MetaError("No WhatsApp phone number found on this account.");
      phoneNumberId = number.id;
      displayNumber = number.display_phone_number;
      displayName = number.verified_name || displayName;
    } else if (!displayNumber) {
      const numbers = await getWabaPhoneNumbers(wabaId, token);
      const number = numbers.find((n) => n.id === phoneNumberId);
      displayNumber = number?.display_phone_number ?? null;
      displayName = number?.verified_name || displayName;
    }
    // One number, one company: webhooks are routed by the number.
    const [clash] = await db
      .select({ id: schema.metaConnections.id })
      .from(schema.metaConnections)
      .where(
        and(
          eq(schema.metaConnections.kind, "whatsapp"),
          eq(schema.metaConnections.externalId, phoneNumberId),
          ne(schema.metaConnections.orgId, session.org.id),
          eq(schema.metaConnections.status, "connected"),
        ),
      )
      .limit(1);
    if (clash) throw new MetaError("This WhatsApp number is already connected to another company. Disconnect it there first.");
    let subscribed = false;
    try {
      await subscribeWaba(wabaId, token);
      subscribed = true;
    } catch (e) {
      console.error("WhatsApp webhook subscribe failed", e);
    }
    try {
      await registerPhoneNumber(phoneNumberId, token);
    } catch (e) {
      // Already registered numbers fail here; messaging still works.
      console.error("WhatsApp number register skipped", e);
    }
    const values = {
      orgId: session.org.id,
      kind: "whatsapp" as const,
      name: displayName ?? displayNumber ?? "WhatsApp",
      externalId: phoneNumberId,
      wabaId,
      phoneNumber: displayNumber,
      encryptedToken: encryptSecret(token),
      hint: token.slice(-4),
      status: "connected" as const,
      webhookSubscribed: subscribed,
      connectedById: session.user.id,
      updatedAt: new Date(),
    };
    const [row] = await db
      .insert(schema.metaConnections)
      .values(values)
      .onConflictDoUpdate({ target: [schema.metaConnections.orgId, schema.metaConnections.kind, schema.metaConnections.externalId], set: values })
      .returning({ id: schema.metaConnections.id });
    await logMetaEvent(row.id, session.org.id, "connected", `WhatsApp connected: ${values.name}${subscribed ? "" : " (webhook subscription needs checking in Meta)"}`);
    return NextResponse.json({ ok: true, name: values.name, phoneNumber: displayNumber, wabaId, subscribed });
  } catch (e) {
    const message = e instanceof MetaError ? e.message : "WhatsApp connection failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
