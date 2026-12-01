import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { findConnection, inboundDomain, logConfirmation, logFailure, receiveLead } from "@/server/inbound/receive";
import { parseLeadEmail, type EmailIn } from "@/server/inbound/parse";

/**
 * Inbound email webhook from the email provider (Postmark, SendGrid Inbound Parse, Mailgun
 * or a Cloudflare Email Worker). Each company's address is <token>@INBOUND_EMAIL_DOMAIN.
 * Protected with INBOUND_EMAIL_SECRET, sent as ?secret=… or as the Basic auth password.
 */
export const maxDuration = 30;

function authorised(req: NextRequest) {
  const secret = process.env.INBOUND_EMAIL_SECRET;
  if (!secret) return false;
  const given = new URL(req.url).searchParams.get("secret") ?? (() => {
    const b = req.headers.get("authorization")?.match(/^Basic\s+(.+)$/i)?.[1];
    if (!b) return null;
    const decoded = Buffer.from(b, "base64").toString("utf8");
    return decoded.slice(decoded.indexOf(":") + 1);
  })();
  return !!given && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
}

type Parsed = EmailIn & { recipients: string[] };

async function read(req: NextRequest): Promise<Parsed | null> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("json")) {
    const j = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!j) return null;
    // Postmark
    if ("TextBody" in j || "HtmlBody" in j || "FromFull" in j) {
      const toFull = (j.ToFull as { Email?: string }[] | undefined) ?? [];
      const ccFull = (j.CcFull as { Email?: string }[] | undefined) ?? [];
      return {
        from: String(j.From ?? ""),
        to: String(j.To ?? ""),
        subject: String(j.Subject ?? ""),
        text: String(j.TextBody ?? ""),
        html: String(j.HtmlBody ?? ""),
        replyTo: j.ReplyTo ? String(j.ReplyTo) : undefined,
        recipients: [String(j.OriginalRecipient ?? ""), ...toFull.map((t) => t.Email ?? ""), ...ccFull.map((t) => t.Email ?? ""), String(j.To ?? "")],
      };
    }
    // Generic / Cloudflare Email Worker
    return {
      from: String(j.from ?? ""),
      to: String(j.to ?? ""),
      subject: String(j.subject ?? ""),
      text: String(j.text ?? ""),
      html: String(j.html ?? ""),
      replyTo: j.replyTo ? String(j.replyTo) : undefined,
      recipients: [String(j.to ?? ""), ...((j.recipients as string[] | undefined) ?? [])],
    };
  }
  if (type.includes("form")) {
    const fd = await req.formData();
    const g = (k: string) => (typeof fd.get(k) === "string" ? String(fd.get(k)) : "");
    let envelopeTo: string[] = [];
    try {
      envelopeTo = (JSON.parse(g("envelope") || "{}").to as string[]) ?? [];
    } catch {
      /* no envelope */
    }
    return {
      from: g("from") || g("sender"),
      to: g("to") || g("recipient"),
      subject: g("subject"),
      text: g("text") || g("body-plain") || g("stripped-text"),
      html: g("html") || g("body-html"),
      replyTo: g("Reply-To") || undefined,
      recipients: [g("recipient"), ...envelopeTo, g("to")],
    };
  }
  return null;
}

export async function POST(req: NextRequest) {
  if (!authorised(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const domain = inboundDomain();
  const mail = await read(req);
  if (!mail || !domain) return NextResponse.json({ ok: true, ignored: "unreadable or no inbound domain set" });

  const tokens = new Set<string>();
  for (const r of mail.recipients.join(",").split(/[,;]/)) {
    const m = r.trim().toLowerCase().match(/([a-z0-9._+-]+)@([a-z0-9.-]+)/);
    if (m && m[2] === domain) tokens.add(m[1].split("+")[0]);
  }
  for (const token of tokens) {
    const row = await findConnection(token);
    if (!row || row.c.kind !== "lead_email" || !row.c.active) continue;
    const result = parseLeadEmail(mail);
    if (result.kind === "confirmation") await logConfirmation(row.c, result.summary, result.detail);
    else if (result.kind === "failed") await logFailure(row.c, result.summary, result.detail);
    else await receiveLead(row.c, result.lead);
  }
  // Always 200 so the email provider doesn't retry endlessly.
  return NextResponse.json({ ok: true, matched: tokens.size });
}
