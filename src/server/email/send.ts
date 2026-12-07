import "server-only";
import { headers } from "next/headers";

/** Send one email through Resend. Never throws: a failed email must not break sign-up. */
export async function sendEmail(msg: { to: string | string[]; subject: string; html: string; text: string; replyTo?: string }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn("email skipped: RESEND_API_KEY not set", msg.subject);
    return { ok: false as const, error: "not configured" };
  }
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || "Orqad AI CRM <onboarding@resend.dev>",
        to: msg.to,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        // Replies reach Devmate management unless the email says otherwise (admin alerts reply to the applicant).
        reply_to: msg.replyTo || process.env.RESEND_REPLY_TO || "management@devmatesolutions.com",
      }),
    });
    if (!r.ok) {
      const body = await r.text();
      console.error("email failed", r.status, body.slice(0, 300));
      return { ok: false as const, error: `${r.status}` };
    }
    return { ok: true as const };
  } catch (e) {
    console.error("email failed", e);
    return { ok: false as const, error: "network" };
  }
}

/** Public address of this app, for links in emails. */
export async function appUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
}
