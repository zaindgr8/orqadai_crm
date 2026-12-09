"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { orgHasProduct } from "@/server/products";
import { encryptSecret } from "@/server/ai/crypto";
import { appUrl } from "@/server/email/send";
import { emailBaseUrl, runEmail, stopRecipient } from "@/server/email/outreach/engine";
import { writeSequence } from "@/server/email/outreach/ai";
import { transportFor } from "@/server/email/outreach/smtp";
import type { EmailStep } from "@/server/db/schema";

export type FormState = { error?: string; ok?: string } | undefined;

/** Owners and managers run Email; agents can look. */
async function requireEmail() {
  const s = await requireUser();
  if (!orgHasProduct(s.org, "email") && !s.user.isPlatformAdmin) throw new Error("Email isn't switched on for your company.");
  if (!canManage(s.user.role) && !s.user.isPlatformAdmin) throw new Error("Only owners and managers can change Email.");
  return s;
}

const refresh = (...paths: string[]) => ["/email", ...paths].forEach((p) => revalidatePath(p));

// ---------- Mailboxes ----------

const Mailbox = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  fromName: z.string().trim().min(2, "Enter the name people see").max(80),
  fromEmail: z.email("Enter the sending address").trim().toLowerCase(),
  smtpHost: z.string().trim().min(3, "Enter the SMTP server, e.g. smtp.gmail.com").max(120),
  smtpPort: z.coerce.number().int().min(1).max(65535),
  smtpUser: z.string().trim().min(3, "Enter the SMTP username (usually the email address)").max(160),
  password: z.string().max(200),
  dailyLimit: z.coerce.number().int().min(1, "Daily limit is at least 1").max(500, "Keep the daily limit under 500"),
  signature: z.string().max(600),
});

export async function saveMailboxAction(_: FormState, fd: FormData): Promise<FormState> {
  let s;
  try { s = await requireEmail(); } catch (e) { return { error: (e as Error).message }; }
  const p = Mailbox.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Check the form" };
  const d = p.data;
  const base = {
    fromName: d.fromName, fromEmail: d.fromEmail, smtpHost: d.smtpHost, smtpPort: d.smtpPort,
    smtpSecure: d.smtpPort === 465, smtpUser: d.smtpUser, dailyLimit: d.dailyLimit, signature: d.signature.trim() || null,
  };
  if (d.id) {
    await db
      .update(schema.emailMailboxes)
      .set({ ...base, ...(d.password ? { encryptedPassword: encryptSecret(d.password), status: "active", lastError: null } : {}) })
      .where(and(eq(schema.emailMailboxes.id, d.id), eq(schema.emailMailboxes.orgId, s.org.id)));
  } else {
    if (!d.password) return { error: "Enter the mailbox password (for Gmail, an app password)." };
    await db.insert(schema.emailMailboxes).values({ ...base, orgId: s.org.id, createdById: s.user.id, encryptedPassword: encryptSecret(d.password) });
  }
  refresh("/email/mailboxes");
  return { ok: "Mailbox saved. Send a test email to check it works." };
}

/** Sign in to the mail server and send a test email to the person testing. */
export async function testMailboxAction(id: string): Promise<FormState> {
  let s;
  try { s = await requireEmail(); } catch (e) { return { error: (e as Error).message }; }
  const [m] = await db.select().from(schema.emailMailboxes).where(and(eq(schema.emailMailboxes.id, id), eq(schema.emailMailboxes.orgId, s.org.id))).limit(1);
  if (!m) return { error: "Mailbox not found." };
  try {
    await transportFor(m).sendMail({
      from: { name: m.fromName, address: m.fromEmail },
      to: s.user.email,
      subject: "Orqad AI Email: test from your mailbox",
      text: `This test came from ${m.fromEmail} through ${m.smtpHost}. Your mailbox is ready for campaigns.`,
    });
    await db.update(schema.emailMailboxes).set({ status: "active", lastError: null }).where(eq(schema.emailMailboxes.id, m.id));
    refresh("/email/mailboxes");
    return { ok: `Sent. Check ${s.user.email}.` };
  } catch (e) {
    const msg = e instanceof Error ? e.message.slice(0, 200) : "Sending failed";
    await db.update(schema.emailMailboxes).set({ status: "error", lastError: msg }).where(eq(schema.emailMailboxes.id, m.id));
    refresh("/email/mailboxes");
    return { error: `The mail server said: ${msg}` };
  }
}

export async function setMailboxPausedAction(id: string, paused: boolean) {
  const s = await requireEmail();
  await db.update(schema.emailMailboxes).set({ status: paused ? "paused" : "active" }).where(and(eq(schema.emailMailboxes.id, id), eq(schema.emailMailboxes.orgId, s.org.id)));
  refresh("/email/mailboxes");
}

export async function deleteMailboxAction(id: string) {
  const s = await requireEmail();
  await db.delete(schema.emailMailboxes).where(and(eq(schema.emailMailboxes.id, id), eq(schema.emailMailboxes.orgId, s.org.id)));
  refresh("/email/mailboxes");
}

// ---------- Campaigns ----------

export async function createCampaignAction(_: FormState, fd: FormData): Promise<FormState> {
  let s;
  try { s = await requireEmail(); } catch (e) { return { error: (e as Error).message }; }
  const name = String(fd.get("name") ?? "").trim();
  if (name.length < 2) return { error: "Give the campaign a name." };
  const [mailbox] = await db.select({ id: schema.emailMailboxes.id }).from(schema.emailMailboxes).where(and(eq(schema.emailMailboxes.orgId, s.org.id), ne(schema.emailMailboxes.status, "paused"))).limit(1);
  const [c] = await db
    .insert(schema.emailCampaigns)
    .values({ orgId: s.org.id, createdById: s.user.id, name: name.slice(0, 120), brief: String(fd.get("brief") ?? "").trim() || null, mailboxId: mailbox?.id ?? null })
    .returning({ id: schema.emailCampaigns.id });
  redirect(`/email/campaigns/${c.id}`);
}

async function ownCampaign(orgId: string, id: string) {
  const [c] = await db.select().from(schema.emailCampaigns).where(and(eq(schema.emailCampaigns.id, id), eq(schema.emailCampaigns.orgId, orgId))).limit(1);
  return c ?? null;
}

const Steps = z
  .array(z.object({ subject: z.string().trim().max(140), body: z.string().trim().max(5000), delayDays: z.coerce.number().int().min(0).max(30) }))
  .max(5, "Five emails at most");

export async function saveCampaignAction(id: string, input: {
  name: string; brief: string; mailboxId: string; steps: EmailStep[]; sendStartHour: number; sendEndHour: number; weekdaysOnly: boolean; autopilot: boolean;
}): Promise<FormState> {
  let s;
  try { s = await requireEmail(); } catch (e) { return { error: (e as Error).message }; }
  const c = await ownCampaign(s.org.id, id);
  if (!c) return { error: "Campaign not found." };
  const steps = Steps.safeParse(input.steps);
  if (!steps.success) return { error: steps.error.issues[0]?.message ?? "Check the emails" };
  const start = Math.min(23, Math.max(0, Math.round(input.sendStartHour)));
  const end = Math.min(24, Math.max(start + 1, Math.round(input.sendEndHour)));
  if (input.mailboxId) {
    const [m] = await db.select({ id: schema.emailMailboxes.id }).from(schema.emailMailboxes).where(and(eq(schema.emailMailboxes.id, input.mailboxId), eq(schema.emailMailboxes.orgId, s.org.id))).limit(1);
    if (!m) return { error: "Pick one of your mailboxes." };
  }
  await db
    .update(schema.emailCampaigns)
    .set({
      name: input.name.trim().slice(0, 120) || c.name,
      brief: input.brief.trim() || null,
      mailboxId: input.mailboxId || null,
      steps: steps.data.map((x, i) => ({ ...x, delayDays: i === 0 ? 0 : Math.max(1, x.delayDays) })),
      sendStartHour: start,
      sendEndHour: end,
      weekdaysOnly: input.weekdaysOnly,
      autopilot: input.autopilot,
      updatedAt: new Date(),
    })
    .where(eq(schema.emailCampaigns.id, id));
  refresh(`/email/campaigns/${id}`);
  return { ok: "Saved." };
}

export async function writeWithAiAction(brief: string, count: number): Promise<{ steps?: EmailStep[]; error?: string }> {
  let s;
  try { s = await requireEmail(); } catch (e) { return { error: (e as Error).message }; }
  if (brief.trim().length < 15) return { error: "Write a sentence or two in the brief first: what you offer, and to whom." };
  const r = await writeSequence(s.org.id, s.user.id, brief, count);
  return "error" in r ? { error: r.error } : { steps: r.steps };
}

export async function startCampaignAction(id: string): Promise<FormState> {
  let s;
  try { s = await requireEmail(); } catch (e) { return { error: (e as Error).message }; }
  const c = await ownCampaign(s.org.id, id);
  if (!c) return { error: "Campaign not found." };
  if (!c.mailboxId) return { error: "Pick the mailbox it sends from, and save." };
  if (!c.steps.length || c.steps.some((x) => !x.subject || !x.body)) return { error: "Every email needs a subject and a message. Save your changes first." };
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.emailRecipients).where(and(eq(schema.emailRecipients.campaignId, id), eq(schema.emailRecipients.status, "active")));
  if (!n) return { error: "Add people to email first." };
  const now = new Date();
  await db.update(schema.emailCampaigns).set({ status: "active", startedAt: c.startedAt ?? now, updatedAt: now }).where(eq(schema.emailCampaigns.id, id));
  // Everyone who hasn't had their first email yet is due now.
  await db
    .update(schema.emailRecipients)
    .set({ nextAt: now })
    .where(and(eq(schema.emailRecipients.campaignId, id), eq(schema.emailRecipients.status, "active"), eq(schema.emailRecipients.nextStep, 0), sql`${schema.emailRecipients.lastSentAt} is null`));
  await runEmail(s.org.id, emailBaseUrl(await appUrl()), { force: true });
  refresh(`/email/campaigns/${id}`, "/email/review");
  return { ok: c.autopilot ? "Started. Emails go out in the send window." : "Started. The first emails are waiting for your OK." };
}

export async function pauseCampaignAction(id: string, pause: boolean) {
  const s = await requireEmail();
  await db.update(schema.emailCampaigns).set({ status: pause ? "paused" : "active", updatedAt: new Date() }).where(and(eq(schema.emailCampaigns.id, id), eq(schema.emailCampaigns.orgId, s.org.id)));
  refresh(`/email/campaigns/${id}`);
}

export async function deleteCampaignAction(id: string) {
  const s = await requireEmail();
  await db.delete(schema.emailCampaigns).where(and(eq(schema.emailCampaigns.id, id), eq(schema.emailCampaigns.orgId, s.org.id), ne(schema.emailCampaigns.status, "active")));
  refresh();
  redirect("/email");
}

// ---------- Recipients ----------

const LINE = /^\s*(?:"?([^",<]*?)"?\s*[,<]\s*)?([^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+)>?\s*$/;

/** Add CRM leads (by status and source) and/or pasted addresses ("Name, email" per line). */
export async function addRecipientsAction(campaignId: string, _: FormState, fd: FormData): Promise<FormState> {
  let s;
  try { s = await requireEmail(); } catch (e) { return { error: (e as Error).message }; }
  const c = await ownCampaign(s.org.id, campaignId);
  if (!c) return { error: "Campaign not found." };
  const status = String(fd.get("status") ?? "");
  const source = String(fd.get("source") ?? "");
  const useLeads = fd.get("fromLeads") === "on";
  const pasted = String(fd.get("pasted") ?? "");

  const rows: { email: string; name: string; leadId: string | null; fields: Record<string, string> }[] = [];
  if (useLeads) {
    const L = schema.leads;
    const leads = await db
      .select({ id: L.id, name: L.name, email: L.email, area: L.area, propertyType: L.propertyType })
      .from(L)
      .where(and(eq(L.orgId, s.org.id), isNotNull(L.email), ne(L.email, ""), status ? eq(L.status, status as schema.LeadStatus) : undefined, source ? eq(L.source, source as schema.LeadSource) : undefined))
      .limit(2000);
    for (const l of leads) {
      const fields: Record<string, string> = {};
      if (l.area) fields.area = l.area;
      if (l.propertyType) fields.propertyType = l.propertyType;
      rows.push({ email: l.email!.trim().toLowerCase(), name: l.name, leadId: l.id, fields });
    }
  }
  let bad = 0;
  for (const line of pasted.split(/\r?\n/).filter((x) => x.trim())) {
    const m = line.match(LINE);
    if (!m) { bad++; continue; }
    rows.push({ email: m[2].toLowerCase(), name: (m[1] ?? "").trim(), leadId: null, fields: {} });
  }
  if (!rows.length) return { error: bad ? "None of those lines has an email address." : "Choose leads or paste some addresses." };

  const unique = [...new Map(rows.map((r) => [r.email, r])).values()];
  const suppressed = new Set((await db.select({ e: schema.emailSuppressions.entry }).from(schema.emailSuppressions).where(eq(schema.emailSuppressions.orgId, s.org.id))).map((x) => x.e));
  const allowed = unique.filter((r) => !suppressed.has(r.email) && !suppressed.has(r.email.split("@")[1]));
  const skipped = unique.length - allowed.length;
  const nextAt = c.status === "active" ? new Date() : null;
  let added = 0;
  for (let i = 0; i < allowed.length; i += 500) {
    const part = allowed.slice(i, i + 500);
    const res = await db
      .insert(schema.emailRecipients)
      .values(part.map((r) => ({ ...r, orgId: s.org.id, campaignId, nextAt })))
      .onConflictDoNothing()
      .returning({ id: schema.emailRecipients.id });
    added += res.length;
  }
  refresh(`/email/campaigns/${campaignId}`);
  const notes = [skipped && `${skipped} on your do-not-contact list`, unique.length - skipped - added && `${unique.length - skipped - added} already in this campaign`, bad && `${bad} lines without an email`].filter(Boolean);
  return { ok: `Added ${added} ${added === 1 ? "person" : "people"}${notes.length ? ` (skipped: ${notes.join(", ")})` : ""}.` };
}

export async function recipientAction(campaignId: string, recipientId: string, what: "replied" | "stopped" | "remove") {
  const s = await requireEmail();
  if (what === "remove") {
    await db.delete(schema.emailRecipients).where(and(eq(schema.emailRecipients.id, recipientId), eq(schema.emailRecipients.orgId, s.org.id)));
  } else {
    await stopRecipient(s.org.id, recipientId, what);
  }
  refresh(`/email/campaigns/${campaignId}`, "/email/review");
}

// ---------- Approvals ----------

export async function approveEmailAction(id: string, edits?: { subject: string; body: string }): Promise<FormState> {
  let s;
  try { s = await requireEmail(); } catch (e) { return { error: (e as Error).message }; }
  const set: Partial<typeof schema.emailOutbox.$inferInsert> = { status: "approved", approvedById: s.user.id };
  if (edits) {
    if (!edits.subject.trim() || edits.body.trim().length < 20) return { error: "Add a subject and a message." };
    set.subject = edits.subject.trim().slice(0, 140);
    set.body = edits.body.trim();
  }
  await db.update(schema.emailOutbox).set(set).where(and(eq(schema.emailOutbox.id, id), eq(schema.emailOutbox.orgId, s.org.id), eq(schema.emailOutbox.status, "pending_review")));
  await runEmail(s.org.id, emailBaseUrl(await appUrl()), { force: true });
  refresh("/email/review");
  return { ok: "Approved." };
}

export async function approveAllAction(campaignId?: string) {
  const s = await requireEmail();
  const O = schema.emailOutbox;
  await db
    .update(O)
    .set({ status: "approved", approvedById: s.user.id })
    .where(and(eq(O.orgId, s.org.id), eq(O.status, "pending_review"), campaignId ? eq(O.campaignId, campaignId) : undefined));
  await runEmail(s.org.id, emailBaseUrl(await appUrl()), { force: true });
  refresh("/email/review");
}

/** Don't send this one, and stop this person's sequence. */
export async function skipEmailAction(id: string) {
  const s = await requireEmail();
  const [o] = await db
    .update(schema.emailOutbox)
    .set({ status: "cancelled" })
    .where(and(eq(schema.emailOutbox.id, id), eq(schema.emailOutbox.orgId, s.org.id), inArray(schema.emailOutbox.status, ["pending_review", "approved"])))
    .returning({ recipientId: schema.emailOutbox.recipientId });
  if (o) await stopRecipient(s.org.id, o.recipientId, "stopped");
  refresh("/email/review");
}

/** Run the queue now instead of waiting for the next minute. */
export async function sendNowAction() {
  const s = await requireEmail();
  await runEmail(s.org.id, emailBaseUrl(await appUrl()), { force: true });
  refresh("/email/review");
}

// ---------- Do not contact ----------

export async function addSuppressionAction(_: FormState, fd: FormData): Promise<FormState> {
  let s;
  try { s = await requireEmail(); } catch (e) { return { error: (e as Error).message }; }
  const entries = String(fd.get("entries") ?? "")
    .split(/[\s,;]+/)
    .map((x) => x.trim().toLowerCase().replace(/^@/, ""))
    .filter((x) => /^([^\s@]+@)?[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(x));
  if (!entries.length) return { error: "Enter an email address or a domain like example.com." };
  await db.insert(schema.emailSuppressions).values(entries.map((entry) => ({ orgId: s.org.id, entry, reason: "manual" }))).onConflictDoNothing();
  // Stop anyone already in a campaign.
  const R = schema.emailRecipients;
  const hit = await db
    .select({ id: R.id, email: R.email })
    .from(R)
    .where(and(eq(R.orgId, s.org.id), inArray(R.status, ["active"])));
  for (const r of hit.filter((r) => entries.includes(r.email.toLowerCase()) || entries.includes(r.email.toLowerCase().split("@")[1]))) {
    await stopRecipient(s.org.id, r.id, "stopped");
  }
  refresh("/email/do-not-contact");
  return { ok: `Added ${entries.length}.` };
}

export async function removeSuppressionAction(id: string) {
  const s = await requireEmail();
  await db.delete(schema.emailSuppressions).where(and(eq(schema.emailSuppressions.id, id), eq(schema.emailSuppressions.orgId, s.org.id)));
  refresh("/email/do-not-contact");
}
