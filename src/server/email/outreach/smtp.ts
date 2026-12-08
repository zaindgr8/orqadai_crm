import "server-only";
import nodemailer from "nodemailer";
import { decryptSecret } from "@/server/ai/crypto";
import type { EmailMailbox } from "@/server/db/schema";

/** A mailbox's SMTP connection. Short timeouts: this runs inside a web request. */
export function transportFor(m: Pick<EmailMailbox, "smtpHost" | "smtpPort" | "smtpSecure" | "smtpUser" | "encryptedPassword">) {
  return nodemailer.createTransport({
    host: m.smtpHost,
    port: m.smtpPort,
    secure: m.smtpSecure,
    auth: { user: m.smtpUser, pass: decryptSecret(m.encryptedPassword) },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Plain text as simple HTML: paragraphs, line breaks and clickable links. */
export function textToHtml(text: string) {
  return text
    .split(/\n{2,}/)
    .map((p) => `<p>${escape(p).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, "<br>")}</p>`)
    .join("\n");
}

/** SMTP refused the address itself (no such mailbox): treat it as a bounce. */
export const isRecipientRejection = (e: unknown) => {
  const code = (e as { responseCode?: number })?.responseCode;
  return code === 550 || code === 551 || code === 553 || code === 554;
};

/** The server refused our sign-in: the mailbox needs fixing, not the email. */
export const isAuthError = (e: unknown) => (e as { code?: string })?.code === "EAUTH" || (e as { responseCode?: number })?.responseCode === 535;
