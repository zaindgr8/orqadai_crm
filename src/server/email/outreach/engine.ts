import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, asc, eq, gte, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { preSendCheck } from "./gate";
import { firstName, renderTemplate } from "./merge";
import { isAuthError, isRecipientRejection, textToHtml, transportFor } from "./smtp";
import { dubaiDayStart, inWindow, nextWindowStart } from "./window";

/**
 * Orqad AI Email's queue, in three moves:
 *  1. stage: a recipient whose next step is due gets that email written into the outbox,
 *     waiting for a person's OK (or already approved when the campaign runs on autopilot);
 *  2. send: approved emails whose time has come leave through the company's own mailbox, after
 *     the pre-send check, inside the send window and under each mailbox's daily limit;
 *  3. a reply, bounce or unsubscribe stops that person's sequence.
 * It runs while people use the app (at most once a minute per company) and from /api/cron/email.
 */

const O = schema.emailOutbox;
const R = schema.emailRecipients;
const C = schema.emailCampaigns;
const DAY = 86_400_000;
/** Emails sent per run: keeps each run short enough for a serverless request. */
const SEND_BATCH = 8;

// ---------- Unsubscribe links ----------

function sign(id: string) {
  const secret = process.env.SESSION_SECRET ?? "";
  return createHmac("sha256", `orqad:email-unsubscribe:${secret}`).update(id).digest("base64url").slice(0, 22);
}

export const unsubscribeToken = (recipientId: string) => `${recipientId}.${sign(recipientId)}`;

export function readUnsubscribeToken(token: string): string | null {
  const [id, sig] = token.split(".");
  if (!id || !sig) return null;
  const want = Buffer.from(sign(id));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? id : null;
}

/** Someone clicked unsubscribe: never email them again, from any campaign of this company. */
export async function unsubscribe(recipientId: string) {
  const [r] = await db.select().from(R).where(eq(R.id, recipientId)).limit(1);
  if (!r) return null;
  await db.insert(schema.emailSuppressions).values({ orgId: r.orgId, entry: r.email.toLowerCase(), reason: "unsubscribed" }).onConflictDoNothing();
  await stopEverywhere(r.orgId, r.email, "unsubscribed");
  return r;
}

// ---------- Stopping a sequence ----------

/** Cancel what's still waiting for these recipients. */
async function cancelQueued(recipientIds: string[]) {
  if (!recipientIds.length) return;
  await db
    .update(O)
    .set({ status: "cancelled" })
    .where(and(inArray(O.recipientId, recipientIds), inArray(O.status, ["pending_review", "approved"])));
}

export async function stopRecipient(orgId: string, recipientId: string, status: "replied" | "stopped" | "bounced" | "unsubscribed") {
  await db
    .update(R)
    .set({ status, nextAt: null, ...(status === "replied" ? { repliedAt: new Date() } : {}) })
    .where(and(eq(R.orgId, orgId), eq(R.id, recipientId)));
  await cancelQueued([recipientId]);
}

/** Stop this address in every campaign of the company (unsubscribe, bounce). */
async function stopEverywhere(orgId: string, email: string, status: "bounced" | "unsubscribed") {
  const rows = await db
    .update(R)
    .set({ status, nextAt: null })
    .where(and(eq(R.orgId, orgId), sql`lower(${R.email}) = ${email.toLowerCase()}`))
    .returning({ id: R.id });
  await cancelQueued(rows.map((r) => r.id));
}

// ---------- 1. Stage due steps ----------

async function stage(orgId: string, now: Date) {
  const due = await db
    .select({ r: R, c: C, org: schema.organizations.name, mailbox: schema.emailMailboxes.fromName })
    .from(R)
    .innerJoin(C, eq(C.id, R.campaignId))
    .innerJoin(schema.organizations, eq(schema.organizations.id, R.orgId))
    .leftJoin(schema.emailMailboxes, eq(schema.emailMailboxes.id, C.mailboxId))
    .where(and(eq(R.orgId, orgId), eq(C.status, "active"), eq(R.status, "active"), isNotNull(R.nextAt), lte(R.nextAt, now)))
    .orderBy(asc(R.nextAt))
    .limit(200);

  for (const { r, c, org, mailbox } of due) {
    const step = c.steps[r.nextStep];
    // Claim it, so two runs never write the same step twice.
    const [claimed] = await db
      .update(R)
      .set(step ? { nextAt: null } : { nextAt: null, status: "finished" })
      .where(and(eq(R.id, r.id), isNotNull(R.nextAt)))
      .returning({ id: R.id });
    if (!claimed || !step) continue;
    const vars = { ...r.fields, firstName: firstName(r.name), name: r.name, senderName: mailbox ?? "", companyName: org };
    await db.insert(O).values({
      orgId,
      campaignId: c.id,
      recipientId: r.id,
      step: r.nextStep,
      subject: renderTemplate(step.subject, vars),
      body: renderTemplate(step.body, vars),
      status: c.autopilot ? "approved" : "pending_review",
      sendAt: nextWindowStart(now, c),
      mailboxId: c.mailboxId,
    });
  }
  return due.length;
}

// ---------- 2. Send approved emails ----------

async function send(orgId: string, now: Date, baseUrl: string) {
  // Claim a batch atomically (another server may run at the same time).
  const claimed = await db.execute<{ id: string }>(sql`
    update ${O} set status = 'sending'
    where id in (
      select o.id from ${O} o join ${C} c on c.id = o.campaign_id
      where o.org_id = ${orgId} and o.status = 'approved' and o.send_at <= ${now.toISOString()}::timestamptz and c.status = 'active'
      order by o.send_at limit ${SEND_BATCH} for update of o skip locked
    ) returning id`);
  const ids = [...claimed].map((x) => x.id);
  if (!ids.length) return { sent: 0, held: 0, blocked: 0, failed: 0 };

  const rows = await db
    .select({ o: O, r: R, c: C, m: schema.emailMailboxes })
    .from(O)
    .innerJoin(R, eq(R.id, O.recipientId))
    .innerJoin(C, eq(C.id, O.campaignId))
    .leftJoin(schema.emailMailboxes, eq(schema.emailMailboxes.id, O.mailboxId))
    .where(inArray(O.id, ids));

  const suppressed = new Set(
    (await db.select({ e: schema.emailSuppressions.entry }).from(schema.emailSuppressions).where(eq(schema.emailSuppressions.orgId, orgId))).map((x) => x.e),
  );
  const sentToday = new Map<string, number>();
  const out = { sent: 0, held: 0, blocked: 0, failed: 0 };

  for (const { o, r, c, m } of rows) {
    const holdUntil = async (at: Date) => {
      out.held++;
      await db.update(O).set({ status: "approved", sendAt: at }).where(eq(O.id, o.id));
    };
    if (r.status !== "active") {
      await db.update(O).set({ status: "cancelled" }).where(eq(O.id, o.id));
      continue;
    }
    if (!inWindow(now, c)) {
      await holdUntil(nextWindowStart(now, c));
      continue;
    }
    if (!m || m.status !== "active") {
      // No usable mailbox: wait an hour and look again (the campaign page says why).
      await holdUntil(new Date(now.getTime() + 3_600_000));
      continue;
    }
    if (!sentToday.has(m.id)) {
      const [{ n }] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(O)
        .where(and(eq(O.mailboxId, m.id), eq(O.status, "sent"), gte(O.sentAt, dubaiDayStart(now))));
      sentToday.set(m.id, n);
    }
    if ((sentToday.get(m.id) ?? 0) >= m.dailyLimit) {
      await holdUntil(nextWindowStart(new Date(dubaiDayStart(now).getTime() + DAY), c));
      continue;
    }

    const reasons = preSendCheck({ to: r.email, subject: o.subject, body: o.body }, suppressed);
    if (reasons.length) {
      out.blocked++;
      await db.update(O).set({ status: "blocked", error: reasons.join(" ") }).where(eq(O.id, o.id));
      await db.update(R).set({ status: "stopped" }).where(eq(R.id, r.id));
      continue;
    }

    const unsubUrl = `${baseUrl}/u/${unsubscribeToken(r.id)}`;
    const text = [o.body.trim(), m.signature?.trim(), `—\nDon't want these emails? Unsubscribe: ${unsubUrl}`].filter(Boolean).join("\n\n");
    try {
      const info = await transportFor(m).sendMail({
        from: { name: m.fromName, address: m.fromEmail },
        to: r.name ? { name: r.name, address: r.email } : r.email,
        subject: o.subject,
        text,
        html: textToHtml(text),
        headers: { "List-Unsubscribe": `<${baseUrl}/api/email/unsubscribe/${unsubscribeToken(r.id)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      });
      out.sent++;
      sentToday.set(m.id, (sentToday.get(m.id) ?? 0) + 1);
      await db.update(O).set({ status: "sent", sentAt: now, messageId: info.messageId ?? null, error: null }).where(eq(O.id, o.id));
      const next = c.steps[o.step + 1];
      await db
        .update(R)
        .set({ lastSentAt: now, nextStep: o.step + 1, nextAt: next ? new Date(now.getTime() + Math.max(1, next.delayDays) * DAY) : null, status: next ? "active" : "finished" })
        .where(eq(R.id, r.id));
      if (r.leadId) {
        await db.insert(schema.activities).values({ orgId, leadId: r.leadId, type: "email", body: `Email sent: ${o.subject}`, meta: { campaignId: c.id, outboxId: o.id, step: o.step + 1 } });
      }
    } catch (e) {
      out.failed++;
      const msg = e instanceof Error ? e.message.slice(0, 300) : "Sending failed";
      await db.update(O).set({ status: "failed", error: msg }).where(eq(O.id, o.id));
      if (isRecipientRejection(e)) {
        await db.insert(schema.emailSuppressions).values({ orgId, entry: r.email.toLowerCase(), reason: "bounced" }).onConflictDoNothing();
        await stopEverywhere(orgId, r.email, "bounced");
      } else if (isAuthError(e)) {
        await db.update(schema.emailMailboxes).set({ status: "error", lastError: "The mail server refused the sign-in. Check the username and app password." }).where(eq(schema.emailMailboxes.id, m.id));
      }
    }
  }
  return out;
}

// ---------- Running it ----------

const g = globalThis as unknown as { __emailRuns?: Map<string, number> };
const lastRun = (g.__emailRuns ??= new Map());

/** Stage and send for one company. Safe to call on every page view: runs at most once a minute per server. */
export async function runEmail(orgId: string, baseUrl: string, opts: { force?: boolean; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  if (!opts.force && now.getTime() - (lastRun.get(orgId) ?? 0) < 55_000) return { skipped: true as const };
  lastRun.set(orgId, now.getTime());
  const staged = await stage(orgId, now);
  return { staged, ...(await send(orgId, now, baseUrl)) };
}

/** Every company with Email switched on and something live (for /api/cron/email). */
export async function runEmailForAll(baseUrl: string) {
  const orgs = await db.selectDistinct({ id: C.orgId }).from(C).where(eq(C.status, "active"));
  const results: Record<string, unknown> = {};
  for (const { id } of orgs) results[id] = await runEmail(id, baseUrl, { force: true }).catch((e) => ({ error: String(e) }));
  return results;
}

/** The public address emails link back to (unsubscribe). */
export function emailBaseUrl(fallback?: string) {
  return (process.env.APP_URL || process.env.PUBLIC_BASE_URL || fallback || "http://localhost:3000").replace(/\/$/, "");
}
