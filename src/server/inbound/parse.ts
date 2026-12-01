import "server-only";
import type { LeadSource, Purpose } from "../db/schema";
import { normalizePhone } from "../leads/core";

/**
 * Turns what arrives from portals, ad platforms and webhooks into a lead.
 * Portal emails differ in layout and change over time, so this reads labelled
 * lines ("Name: …", "Phone: …") first and falls back to patterns.
 */

export type ParsedLead = {
  name: string;
  phone?: string;
  email?: string;
  source: LeadSource;
  purpose?: Purpose;
  propertyType?: string;
  area?: string;
  bedrooms?: number;
  budgetMax?: number;
  message?: string;
  externalRef?: string;
};

export type EmailIn = { from: string; to: string; subject: string; text: string; html?: string; replyTo?: string };

export type EmailResult =
  | { kind: "lead"; lead: ParsedLead }
  | { kind: "confirmation"; summary: string; detail: string }
  | { kind: "failed"; summary: string; detail: string };

const PORTAL_DOMAINS = /(propertyfinder|bayut|dubizzle|empg|mailer|noreply|no-reply|notifications?)\b/i;

export function htmlToText(html: string) {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d|table)>/gi, "\n")
    .replace(/<\/t[dh]>/gi, "\t")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/ +/g, " ")
    .replace(/[ \t]*\t[ \t]*/g, "\t")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export function detectSource(...parts: string[]): LeadSource {
  const s = parts.join(" ").toLowerCase();
  if (s.includes("propertyfinder") || s.includes("property finder")) return "property_finder";
  if (s.includes("dubizzle")) return "dubizzle";
  if (s.includes("bayut")) return "bayut";
  if (s.includes("facebook")) return "facebook";
  if (s.includes("instagram")) return "instagram";
  return "email";
}

/** Value after a label on the same line, or on the next line when the label stands alone. */
function labelled(lines: string[], labels: RegExp): string | undefined {
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(new RegExp(`^\\s*(?:${labels.source})\\s*(?:[:：\\-–]|\\t)\\s*([^\\t]+)`, "i"));
    if (m && m[1].trim()) return m[1].trim();
    if (new RegExp(`^\\s*(?:${labels.source})\\s*[:：]?\\s*$`, "i").test(lines[i]) && lines[i + 1]?.trim()) return lines[i + 1].trim();
  }
  return undefined;
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const EMAIL_ONE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+|00)?\d[\d\s().-]{7,17}\d/g;

function firstPhone(text: string) {
  for (const m of text.match(PHONE_RE) ?? []) {
    const digits = m.replace(/\D/g, "");
    if (digits.length < 9 || digits.length > 15) continue;
    if (/^(19|20)\d{2}/.test(digits) && digits.length <= 12 && !m.trim().startsWith("+")) continue; // dates and refs
    const n = normalizePhone(m);
    if (n) return m.trim();
  }
  return undefined;
}

function money(v?: string) {
  if (!v) return undefined;
  const s = v.replace(/,/g, "").toLowerCase();
  const m = s.match(/(\d+(?:\.\d+)?)\s*(m|mn|million|k|thousand)?/);
  if (!m) return undefined;
  let n = Number(m[1]);
  if (m[2]?.startsWith("m")) n *= 1_000_000;
  else if (m[2]?.startsWith("k") || m[2] === "thousand") n *= 1_000;
  return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
}

const L = {
  name: /(?:full\s*)?name|client(?:'s)?\s*name|customer(?:'s)?\s*name|contact\s*name|lead\s*name|enquirer|sender\s*name|first\s*name/,
  last: /last\s*name|surname/,
  phone: /phone(?:\s*number)?|mobile(?:\s*number)?|contact\s*(?:number|no\.?)|tel(?:ephone)?|whatsapp(?:\s*number)?|cell/,
  email: /e-?mail(?:\s*address)?/,
  message: /message|enquiry|inquiry|comments?|notes?|question/,
  ref: /(?:property\s*|listing\s*|ad\s*)?(?:reference|ref\.?|id)(?:\s*(?:no\.?|number))?|permit(?:\s*number)?/,
  area: /location|area|community|neighbou?rhood/,
  type: /property\s*type|unit\s*type/,
  beds: /bedrooms?|beds?/,
  budget: /budget|price/,
};

/** Read a portal or forwarded enquiry email. */
export function parseLeadEmail(e: EmailIn): EmailResult {
  const text = (e.text?.trim() ? e.text : htmlToText(e.html ?? "")).replace(/\r/g, "");
  const subject = e.subject ?? "";

  // Gmail and Outlook ask the forwarding address to confirm before forwarding starts.
  if (/forwarding-noreply@google\.com/i.test(e.from) || /gmail forwarding confirmation/i.test(subject)) {
    const code = text.match(/confirmation code:\s*(\d{6,})/i)?.[1] ?? subject.match(/#(\d{6,})/)?.[1];
    const link = text.match(/https:\/\/mail(?:-settings)?\.google\.com\/mail\/[^\s)>\]]+/i)?.[0];
    return {
      kind: "confirmation",
      summary: code ? `Gmail forwarding confirmation code: ${code}` : "Gmail sent a forwarding confirmation",
      detail: [code && `Code: ${code}`, link && `Or open this link to confirm: ${link}`].filter(Boolean).join("\n") || text.slice(0, 800),
    };
  }
  if (/verify|confirm/i.test(subject) && /forward/i.test(subject + text.slice(0, 400))) {
    return { kind: "confirmation", summary: `Confirmation email: ${subject.slice(0, 120)}`, detail: text.slice(0, 1200) };
  }

  const lines = text
    .split("\n")
    .map((l) => l.replace(/^[>\s*•-]+/, "").replace(/\t+$/, "").trim())
    .filter(Boolean);
  const source = detectSource(e.from, subject, text.slice(0, 3000));

  let name = labelled(lines, L.name);
  const last = labelled(lines, L.last);
  if (name && last && !name.includes(last)) name = `${name} ${last}`;
  const phoneRaw = labelled(lines, L.phone);
  const phone = (phoneRaw && firstPhone(phoneRaw)) || firstPhone(text);

  const emailLabel = labelled(lines, L.email)?.match(EMAIL_RE)?.[0];
  const own = new Set([e.from, e.to].flatMap((x) => (x.match(EMAIL_RE) ?? []).map((a) => a.toLowerCase())));
  const candidates = [emailLabel, e.replyTo?.match(EMAIL_RE)?.[0], ...(text.match(EMAIL_RE) ?? [])].filter(Boolean) as string[];
  const email = candidates.find((a) => !own.has(a.toLowerCase()) && !PORTAL_DOMAINS.test(a.split("@")[1] ?? "") && !PORTAL_DOMAINS.test(a.split("@")[0]));

  if (!phone && !email) {
    return { kind: "failed", summary: `Couldn't find a phone number or email in "${subject.slice(0, 80) || "an email"}"`, detail: text.slice(0, 1500) };
  }

  if (!name) {
    const fromName = e.replyTo?.replace(/<.*>/, "").replace(/"/g, "").trim();
    name = fromName && !EMAIL_ONE.test(fromName) ? fromName : email ? email.split("@")[0].replace(/[._-]+/g, " ") : "New enquiry";
  }

  const ref = labelled(lines, L.ref) ?? subject.match(/\b([A-Z]{2,}[-_ ]?\d{3,}[-\w]*)\b/)?.[1];
  const message = labelled(lines, L.message);
  const beds = labelled(lines, L.beds)?.match(/\d+/)?.[0];
  const isRent = /\brent|rental|lease\b/i.test(subject + " " + (message ?? ""));
  return {
    kind: "lead",
    lead: {
      name: name.slice(0, 200),
      phone,
      email,
      source,
      purpose: isRent ? "rent" : undefined,
      propertyType: labelled(lines, L.type)?.slice(0, 80),
      area: labelled(lines, L.area)?.slice(0, 120),
      bedrooms: beds ? Math.min(20, Number(beds)) : undefined,
      budgetMax: money(labelled(lines, L.budget)),
      message: (message ? `${message}\n\n` : "") + `Email: ${subject}`.slice(0, 3900),
      externalRef: ref?.slice(0, 200),
    },
  };
}

/* ---------- webhooks: any JSON or form shape ---------- */

function flatten(obj: unknown, out: Record<string, unknown> = {}, prefix = ""): Record<string, unknown> {
  if (Array.isArray(obj)) {
    // Field lists such as [{ name: "phone", value: "…" }] (Facebook, form tools)
    for (const it of obj) {
      if (it && typeof it === "object" && !Array.isArray(it)) {
        const o = it as Record<string, unknown>;
        const key = o.name ?? o.key ?? o.field ?? o.column_id ?? o.column_name ?? o.label;
        const val = o.value ?? o.values ?? o.string_value ?? o.answer;
        if (typeof key === "string" && val !== undefined) out[key.toLowerCase()] = Array.isArray(val) ? val.join(", ") : val;
        else flatten(o, out, prefix);
      }
    }
    return out;
  }
  if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      const key = k.toLowerCase();
      if (v && typeof v === "object") flatten(v, out, `${key}.`);
      else {
        out[key] ??= v;
        if (prefix) out[`${prefix}${key}`] ??= v;
      }
    }
  }
  return out;
}

const pick = (f: Record<string, unknown>, keys: string[]) => {
  for (const k of keys) {
    const v = f[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
  }
  return undefined;
};

/** Map a webhook payload of any common shape to a lead. */
export function parseWebhook(body: unknown, source: LeadSource): ParsedLead | { error: string } {
  const f = flatten(body);
  const first = pick(f, ["first_name", "firstname", "first name", "given_name"]);
  const last = pick(f, ["last_name", "lastname", "last name", "family_name", "surname"]);
  const name = pick(f, ["name", "full_name", "fullname", "full name", "contact_name", "client_name", "customer_name", "lead_name"]) ?? ([first, last].filter(Boolean).join(" ") || undefined);
  const phone = pick(f, ["phone", "phone_number", "phonenumber", "mobile", "mobile_number", "contact_number", "telephone", "tel", "whatsapp", "cell", "contact.phone", "client.phone"]);
  const email = pick(f, ["email", "email_address", "e-mail", "contact_email", "contact.email", "client.email"])?.match(EMAIL_RE)?.[0];
  if (!phone && !email) return { error: "No phone or email found in the data. Send a field called phone or email." };
  const beds = pick(f, ["bedrooms", "beds", "bedroom"]);
  return {
    name: (name ?? email?.split("@")[0] ?? "New enquiry").slice(0, 200),
    phone,
    email,
    source,
    propertyType: pick(f, ["property_type", "propertytype", "type"])?.slice(0, 80),
    area: pick(f, ["area", "location", "community", "city"])?.slice(0, 120),
    bedrooms: beds && /^\d+$/.test(beds) ? Math.min(20, Number(beds)) : undefined,
    budgetMax: money(pick(f, ["budget", "budget_max", "max_budget", "price"])),
    message: pick(f, ["message", "comments", "comment", "notes", "enquiry", "inquiry", "question"])?.slice(0, 3900),
    externalRef: pick(f, ["reference", "ref", "listing_ref", "listing_reference", "property_reference", "property_id", "listing_id", "ad_id", "campaign", "campaign_name"])?.slice(0, 200),
  };
}

/* ---------- Google Ads lead form extensions ---------- */

export type GoogleAdsLead = {
  google_key?: string;
  is_test?: boolean;
  lead_id?: string;
  campaign_id?: string | number;
  form_id?: string | number;
  user_column_data?: { column_id?: string; column_name?: string; string_value?: string }[];
};

export function parseGoogleAds(b: GoogleAdsLead): ParsedLead | { error: string } {
  const col = (...ids: string[]) => b.user_column_data?.find((c) => c.column_id && ids.includes(c.column_id))?.string_value?.trim();
  const name = col("FULL_NAME") ?? [col("FIRST_NAME"), col("LAST_NAME")].filter(Boolean).join(" ");
  const phone = col("PHONE_NUMBER", "WORK_PHONE");
  const email = col("EMAIL", "WORK_EMAIL");
  if (!phone && !email) return { error: "The Google Ads lead had no phone or email." };
  const others = (b.user_column_data ?? [])
    .filter((c) => !["FULL_NAME", "FIRST_NAME", "LAST_NAME", "PHONE_NUMBER", "WORK_PHONE", "EMAIL", "WORK_EMAIL"].includes(c.column_id ?? ""))
    .map((c) => `${c.column_name ?? c.column_id}: ${c.string_value}`)
    .join("\n");
  return {
    name: (name || email?.split("@")[0] || "Google Ads lead").slice(0, 200),
    phone,
    email,
    source: "google",
    area: col("CITY", "REGION")?.slice(0, 120),
    message: others ? others.slice(0, 3900) : undefined,
    externalRef: b.campaign_id ? `Google Ads campaign ${b.campaign_id}` : undefined,
  };
}
