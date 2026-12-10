import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Meta Graph API calls for the Orqad AI CRM app (App ID 1892860892071316).
 * Every call here runs server-side. The App Secret never leaves the server.
 */
export const GRAPH_VERSION = "v21.0";
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;

export function metaEnv() {
  return {
    appId: process.env.META_APP_ID?.trim() || null,
    appSecret: process.env.META_APP_SECRET?.trim() || null,
    verifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN?.trim() || null,
    whatsappConfigId: process.env.META_WHATSAPP_CONFIG_ID?.trim() || null,
  };
}

export class MetaError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

type GraphErrorBody = { error?: { message?: string; type?: string; code?: number; error_subcode?: number } };

async function graphFetch<T>(path: string, opts: { method?: string; token?: string | null; params?: Record<string, string>; body?: Record<string, unknown> }): Promise<T> {
  const url = new URL(`${GRAPH}${path}`);
  if (opts.params) for (const [k, v] of Object.entries(opts.params)) url.searchParams.set(k, v);
  if (opts.token) url.searchParams.set("access_token", opts.token);
  const res = await fetch(url, {
    method: opts.method ?? "GET",
    headers: opts.body ? { "content-type": "application/json" } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = (await res.json().catch(() => null)) as GraphErrorBody | (T & GraphErrorBody) | null;
  if (!res.ok) {
    const msg = data?.error?.message ?? `Meta request failed (${res.status})`;
    throw new MetaError(msg, res.status);
  }
  if (!data || typeof data !== "object" || data.error) {
    throw new MetaError(data?.error?.message ?? "Meta returned an unexpected response.", res.status);
  }
  return data as T;
}

export function graphGet<T>(path: string, token: string | null, params?: Record<string, string>): Promise<T> {
  return graphFetch<T>(path, { token, params });
}

export function graphPost<T>(path: string, token: string | null, body: Record<string, unknown>): Promise<T> {
  return graphFetch<T>(path, { method: "POST", token, body });
}

export function graphDelete<T>(path: string, token: string | null): Promise<T> {
  return graphFetch<T>(path, { method: "DELETE", token });
}

/** Check the X-Hub-Signature-256 header Meta sends with every webhook POST. */
export function verifyMetaSignature(rawBody: string, signature: string | null, appSecret: string): boolean {
  if (!signature || !signature.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const given = Buffer.from(signature.slice("sha256=".length), "utf8");
  const want = Buffer.from(expected, "utf8");
  return given.length === want.length && timingSafeEqual(given, want);
}

// ---------- OAuth ----------

export type TokenResponse = { access_token: string; token_type: string; expires_in: number };

/** Exchange an OAuth code for a token. redirect_uri is required for the login dialog flow and omitted for Embedded Signup. */
export async function exchangeCode(code: string, appId: string, appSecret: string, redirectUri?: string): Promise<TokenResponse> {
  const params: Record<string, string> = { client_id: appId, client_secret: appSecret, code };
  if (redirectUri) params.redirect_uri = redirectUri;
  return graphGet<TokenResponse>("/oauth/access_token", null, params);
}

/**
 * Swap a short-lived user token for a long-lived one (about 60 days).
 * Business-integration system-user tokens (what WhatsApp Embedded Signup
 * returns) cannot always be exchanged this way and Meta rejects the swap;
 * in that case keep the code-exchange token instead of failing the connect.
 */
export async function exchangeForLongLived(shortToken: string, appId: string, appSecret: string): Promise<TokenResponse> {
  try {
    return await graphGet<TokenResponse>("/oauth/access_token", null, {
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: shortToken,
    });
  } catch (e) {
    console.error("Long-lived token exchange failed; keeping the code-exchange token", e instanceof MetaError ? e.message : e);
    return { access_token: shortToken, token_type: "bearer", expires_in: 0 };
  }
}

// ---------- Facebook Pages ----------

export type GraphPage = { id: string; name: string; access_token: string };

export async function getUserPages(userToken: string): Promise<GraphPage[]> {
  const data = await graphGet<{ data: GraphPage[] }>("/me/accounts", userToken, { fields: "id,name,access_token", limit: "100" });
  return data.data ?? [];
}

/** Subscribe a Page to leadgen webhooks for this app. */
export async function subscribePage(pageId: string, pageToken: string): Promise<void> {
  await graphPost(`/${pageId}/subscribed_apps`, pageToken, { subscribed_fields: "leadgen" });
}

/** Stop leadgen webhooks for a Page when the agency disconnects it. */
export async function unsubscribePage(pageId: string, pageToken: string): Promise<void> {
  await graphDelete(`/${pageId}/subscribed_apps`, pageToken);
}

// ---------- Lead Ads ----------

export type MetaLeadField = { name: string; values: string[] };

export type MetaLeadgen = {
  id: string;
  created_time: string;
  ad_id?: string;
  form_id?: string;
  field_data: MetaLeadField[];
};

export async function fetchLeadgen(leadgenId: string, pageToken: string): Promise<MetaLeadgen> {
  return graphGet<MetaLeadgen>(`/${leadgenId}`, pageToken, { fields: "field_data,ad_id,form_id,created_time" });
}

const FIRST = (fields: MetaLeadField[], names: string[]): string | null => {
  for (const n of names) {
    const f = fields.find((x) => x.name.toLowerCase() === n);
    const v = f?.values?.[0]?.trim();
    if (v) return v;
  }
  return null;
};

/** Turn leadgen field_data into the fields Orqad AI CRM needs. Anything else goes into the message. */
export function mapLeadFields(lead: MetaLeadgen): { name: string; email: string | null; phone: string | null; message: string } {
  const f = lead.field_data ?? [];
  const first = FIRST(f, ["first_name"]);
  const last = FIRST(f, ["last_name"]);
  const name = FIRST(f, ["full_name", "name"]) ?? ([first, last].filter(Boolean).join(" ") || "Facebook lead");
  const email = FIRST(f, ["email", "email_address"]);
  const phone = FIRST(f, ["phone_number", "phone", "mobile_number", "mobile"]);
  const known = new Set(["full_name", "name", "first_name", "last_name", "email", "email_address", "phone_number", "phone", "mobile_number", "mobile"]);
  const extra = f
    .filter((x) => !known.has(x.name.toLowerCase()) && x.values?.[0])
    .map((x) => `${x.name}: ${x.values.join(", ")}`);
  if (lead.ad_id) extra.push(`ad_id: ${lead.ad_id}`);
  if (lead.form_id) extra.push(`form_id: ${lead.form_id}`);
  return { name, email, phone, message: extra.length ? `Facebook lead form. ${extra.join(" · ")}` : "Facebook lead form." };
}

// ---------- WhatsApp Business ----------

export type GraphBusiness = { id: string; name: string };
export type GraphWaba = { id: string; name: string };
export type GraphPhoneNumber = { id: string; display_phone_number: string; verified_name: string };

export async function getUserBusinesses(userToken: string): Promise<GraphBusiness[]> {
  const data = await graphGet<{ data: GraphBusiness[] }>("/me/businesses", userToken, { fields: "id,name", limit: "50" });
  return data.data ?? [];
}

export async function getOwnedWabas(businessId: string, token: string): Promise<GraphWaba[]> {
  const data = await graphGet<{ data: GraphWaba[] }>(`/${businessId}/owned_whatsapp_business_accounts`, token, { fields: "id,name", limit: "50" });
  return data.data ?? [];
}

export async function getWabaPhoneNumbers(wabaId: string, token: string): Promise<GraphPhoneNumber[]> {
  const data = await graphGet<{ data: GraphPhoneNumber[] }>(`/${wabaId}/phone_numbers`, token, { fields: "id,display_phone_number,verified_name", limit: "50" });
  return data.data ?? [];
}

/**
 * Subscribe a WhatsApp Business Account to message webhooks for this app.
 * The override callback is set explicitly: a WABA previously connected to
 * another app (e.g. a BSP) can carry that app's webhook override, and a
 * plain subscribe does not clear it, so inbound messages never arrive.
 */
export async function subscribeWaba(wabaId: string, token: string): Promise<void> {
  const { verifyToken } = metaEnv();
  const body: Record<string, unknown> = {};
  if (verifyToken) {
    body.override_callback_uri = "https://orqadcrm.devmatesolutions.com/api/webhooks/meta";
    body.verify_token = verifyToken;
  }
  await graphPost(`/${wabaId}/subscribed_apps`, token, body);
}

/** Stop message webhooks for a WhatsApp Business Account when the agency disconnects it. */
export async function unsubscribeWaba(wabaId: string, token: string): Promise<void> {
  await graphDelete(`/${wabaId}/subscribed_apps`, token);
}

/**
 * The number's two-step verification PIN, which Meta requires to register it. Derived from
 * SESSION_SECRET so the same number always gets the same PIN (re-registering keeps working)
 * without storing another secret.
 */
export function whatsappPin(phoneNumberId: string) {
  const h = createHmac("sha256", process.env.SESSION_SECRET ?? "").update(`wa-pin:${phoneNumberId}`).digest();
  return String(100000 + (h.readUInt32BE(0) % 900000));
}

/** Register a phone number for Cloud API messaging. Already-registered numbers return an error, which callers may ignore. */
export async function registerPhoneNumber(phoneNumberId: string, token: string): Promise<void> {
  await graphPost(`/${phoneNumberId}/register`, token, { messaging_product: "whatsapp", pin: whatsappPin(phoneNumberId) });
}

/**
 * The WhatsApp account the person picked in the Embedded Signup pop-up, read from the token's
 * granted scopes. More reliable than guessing from their businesses when they manage several.
 */
export async function wabaFromToken(token: string, appId: string, appSecret: string): Promise<string | null> {
  const dbg = await graphGet<{ data?: { granular_scopes?: { scope: string; target_ids?: string[] }[] } }>("/debug_token", null, {
    input_token: token,
    access_token: `${appId}|${appSecret}`,
  }).catch(() => null);
  const scopes = dbg?.data?.granular_scopes ?? [];
  return (
    scopes.find((x) => x.scope === "whatsapp_business_management")?.target_ids?.[0] ??
    scopes.find((x) => x.scope === "whatsapp_business_messaging")?.target_ids?.[0] ??
    null
  );
}

/** Send a plain text WhatsApp message through the Cloud API. */
export async function sendWhatsAppText(
  phoneNumberId: string,
  token: string,
  to: string,
  body: string,
): Promise<{ messages: { id: string }[] }> {
  return graphPost<{ messages: { id: string }[] }>(`/${phoneNumberId}/messages`, token, {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "text",
    text: { preview_url: false, body },
  });
}
