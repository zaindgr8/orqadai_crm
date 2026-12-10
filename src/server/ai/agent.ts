import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "../db";
import { leadScope } from "../leads/access";
import { assistantTools, callTool, SERVER_INSTRUCTIONS, toolTitle } from "../mcp/tools";
import type { McpSession } from "../mcp/auth";
import { decryptSecret } from "./crypto";
import { ProviderError, runReliably, targetLabel, type AiWithBackup, type ChatMsg, type ReadyAi, type ToolCall } from "./providers";

/** What the browser receives, one JSON object per line. */
export type AssistantEvent =
  | { type: "conversation"; id: string; title: string }
  | { type: "text"; text: string }
  | { type: "tool"; id: string; name: string; title: string; status: "running" | "done" | "error" }
  | { type: "confirm"; actions: ActionSummary[] }
  | { type: "error"; message: string }
  | { type: "done" };

export type ActionSummary = { title: string; details: string[] };
export type AssistantContext = { type: "lead" | "listing" | "project"; id: string } | null;

export type AssistantInput = {
  conversationId?: string | null;
  message?: string | null;
  confirm?: { approve: boolean } | null;
  context?: AssistantContext;
};

/** What the chat shows when a conversation is reopened. */
export type DisplayItem =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string }
  | { kind: "tool"; title: string; error: boolean }
  | { kind: "confirm"; actions: ActionSummary[]; decision: "pending" | "approved" | "declined" };

const MAX_STEPS = 8;
const MAX_RESULT = 12_000;
const DUBAI = 4 * 3_600_000;

type Row = schema.AiMessage;
type Meta = {
  toolCalls?: ToolCall[];
  raw?: unknown;
  provider?: schema.AiProvider;
  pending?: boolean;
  decision?: "approved" | "declined";
  summaries?: ActionSummary[];
  toolCallId?: string;
  name?: string;
  isError?: boolean;
  usage?: { input: number; output: number };
  model?: string;
};

function toChat(rows: Row[]): ChatMsg[] {
  return rows.map((r) => {
    const m = r.meta as Meta;
    if (r.role === "user") return { role: "user", text: r.content };
    if (r.role === "tool") return { role: "tool", toolCallId: m.toolCallId ?? "", name: m.name ?? "", result: r.content, isError: !!m.isError };
    return { role: "assistant", text: r.content, toolCalls: m.toolCalls ?? [], raw: m.raw, provider: m.provider };
  });
}

export function toDisplay(rows: Row[]): DisplayItem[] {
  const out: DisplayItem[] = [];
  for (const r of rows) {
    const m = r.meta as Meta;
    if (r.role === "user") out.push({ kind: "user", text: r.content });
    else if (r.role === "tool") out.push({ kind: "tool", title: toolTitle(m.name ?? ""), error: !!m.isError });
    else {
      if (r.content) out.push({ kind: "assistant", text: r.content });
      if (m.summaries?.length) out.push({ kind: "confirm", actions: m.summaries, decision: m.pending ? "pending" : (m.decision ?? "approved") });
    }
  }
  return out;
}

/** The company's AI key: set by its owner or a manager, or assigned from the admin panel. */
export async function companyAi(orgId: string) {
  const [row] = await db.select().from(schema.aiSettings).where(eq(schema.aiSettings.orgId, orgId)).limit(1);
  return row ?? null;
}

/** A person's own AI key, if they added one. */
export async function personalAi(userId: string) {
  const [row] = await db.select().from(schema.aiUserSettings).where(eq(schema.aiUserSettings.userId, userId)).limit(1)
    // Before migration 0016 has run there are no personal keys, so fall back to the company's.
    .catch((e: { cause?: { code?: string } }) => {
      if (e.cause?.code === "42P01") return [];
      throw e;
    });
  return row ?? null;
}

/**
 * The AI this person uses: their own key if they added one, otherwise the company's.
 * Acting without a Confirm card is always the company owner's choice.
 */
export async function aiSettingsFor(orgId: string, userId: string) {
  const [mine, company] = await Promise.all([personalAi(userId), companyAi(orgId)]);
  const row = mine ?? company;
  return row ? { ...row, autoAct: company?.autoAct ?? false, own: !!mine } : null;
}

/** The same, with the key decrypted. */
export async function loadAiConfig(orgId: string, userId: string) {
  const cfg = await aiSettingsFor(orgId, userId);
  if (!cfg) return null;
  const ready = { ...cfg, key: decryptSecret(cfg.encryptedKey) };
  // With a key of their own, the company's AI steps in when theirs is slow or at its limit.
  const company = cfg.own ? await companyAi(orgId) : null;
  let backup: ReadyAi | null = null;
  try {
    if (company) backup = { provider: company.provider, providerName: company.providerName, baseUrl: company.baseUrl, model: company.model, key: decryptSecret(company.encryptedKey) };
  } catch {
    /* the company's key can't be read, so there is no backup */
  }
  return { ...ready, backup: backup && backup.key !== ready.key ? backup : null };
}

async function contextLine(s: McpSession, ctx: AssistantContext) {
  if (!ctx) return "";
  if (ctx.type === "lead") {
    const [l] = await db.select({ id: schema.leads.id, name: schema.leads.name }).from(schema.leads).where(and(leadScope(s), eq(schema.leads.id, ctx.id))).limit(1);
    return l ? `The user has the lead "${l.name}" (lead_id ${l.id}) open on screen. "This lead" or "him/her" means this lead.` : "";
  }
  if (ctx.type === "listing") {
    const [l] = await db.select({ id: schema.listings.id, ref: schema.listings.ref, title: schema.listings.title }).from(schema.listings).where(and(eq(schema.listings.orgId, s.org.id), eq(schema.listings.id, ctx.id))).limit(1);
    return l ? `The user has listing ${l.ref} "${l.title}" (listing_id ${l.id}) open on screen. "This listing" means it.` : "";
  }
  const [p] = await db.select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(and(eq(schema.projects.orgId, s.org.id), eq(schema.projects.id, ctx.id))).limit(1);
  return p ? `The user has the project "${p.name}" (project_id ${p.id}) open on screen. "This project" means it.` : "";
}

function systemPrompt(s: McpSession, autoAct: boolean, ctx: string) {
  const now = new Date(Date.now() + DUBAI).toISOString().replace("T", " ").slice(0, 16);
  return [
    `You are Nova, the AI sales teammate inside Orqad AI CRM (part of the Orqad AI family), working for ${s.org.name}, a real estate company in the UAE.`,
    `You are talking to ${s.user.name} (${s.user.role}). It is ${now} in Dubai (UTC+4). Money is AED.`,
    SERVER_INSTRUCTIONS,
    "How to work:",
    "- Look things up with the tools before answering. Never invent leads, listings, numbers or names.",
    autoAct
      ? "- To change anything, call the action tool directly. It runs straight away, so be sure of the details first."
      : "- To change anything, call the action tool directly. Orqad AI CRM shows the user a Confirm card before it runs, so don't ask for permission in text first.",
    "- Keep answers short and in plain words. Use short lists. Refer to leads and listings by name, not ID. Show phone numbers as +971 numbers.",
    "- Reply in the language the user writes in (English or Arabic).",
    "- When asked for a WhatsApp or email message, write it ready to copy and send.",
    "- You only see what this user is allowed to see. If something is missing, say so.",
    ctx,
  ]
    .filter(Boolean)
    .join("\n");
}

async function describe(s: McpSession, call: ToolCall): Promise<ActionSummary> {
  const details: string[] = [];
  const a = call.args;
  const one = async <T,>(p: Promise<T[]>) => (await p)[0];
  if (typeof a.lead_id === "string") {
    const l = await one(db.select({ name: schema.leads.name }).from(schema.leads).where(and(leadScope(s), eq(schema.leads.id, a.lead_id))).limit(1));
    details.push(`Lead: ${l?.name ?? "unknown lead"}`);
  }
  if (typeof a.listing_id === "string") {
    const l = await one(db.select({ ref: schema.listings.ref, title: schema.listings.title }).from(schema.listings).where(and(eq(schema.listings.orgId, s.org.id), eq(schema.listings.id, a.listing_id))).limit(1));
    details.push(`Listing: ${l ? `${l.ref} ${l.title}` : "unknown listing"}`);
  }
  if (typeof a.project_id === "string") {
    const p = await one(db.select({ name: schema.projects.name }).from(schema.projects).where(and(eq(schema.projects.orgId, s.org.id), eq(schema.projects.id, a.project_id))).limit(1));
    details.push(`Project: ${p?.name ?? "unknown project"}`);
  }
  if (typeof a.unit_id === "string") {
    const u = await one(db.select({ unitNo: schema.units.unitNo }).from(schema.units).where(and(eq(schema.units.orgId, s.org.id), eq(schema.units.id, a.unit_id))).limit(1));
    details.push(`Unit: ${u?.unitNo ?? "unknown unit"}`);
  }
  if (typeof a.task_id === "string") {
    const t = await one(db.select({ title: schema.tasks.title }).from(schema.tasks).where(and(eq(schema.tasks.orgId, s.org.id), eq(schema.tasks.id, a.task_id))).limit(1));
    details.push(`Task: ${t?.title ?? "unknown task"}`);
  }
  for (const [k, v] of Object.entries(a)) {
    if (k.endsWith("_id") || v === null || v === undefined || v === "") continue;
    const label = k.replace(/_aed$/, " (AED)").replace(/_/g, " ");
    const value =
      typeof v === "number" && k.endsWith("_aed")
        ? v.toLocaleString("en-US")
        : typeof v === "object"
          ? JSON.stringify(v)
          : ["type", "status", "priority", "purpose", "looking_to", "lost_reason"].includes(k)
            ? String(v).replace(/_/g, " ")
            : String(v);
    details.push(`${label[0].toUpperCase()}${label.slice(1)}: ${value.length > 160 ? `${value.slice(0, 160)}…` : value}`);
  }
  return { title: toolTitle(call.name), details };
}

/**
 * Run the assistant for one user turn (a new message, or a Confirm / Cancel answer)
 * and yield progress events. Everything is saved, so the chat can be reopened later.
 */
export async function* runAssistant(s: McpSession, input: AssistantInput): AsyncGenerator<AssistantEvent> {
  const cfg = await loadAiConfig(s.org.id, s.user.id).catch(() => null);
  if (!cfg) {
    yield { type: "error", message: "Add an AI key in Settings → AI assistant to start." };
    return;
  }

  let clock = Date.now();
  const tick = () => new Date((clock = Math.max(clock + 1, Date.now())));
  const save = async (conversationId: string, role: schema.AiMessage["role"], content: string, meta: Meta = {}) => {
    const [r] = await db.insert(schema.aiMessages).values({ conversationId, orgId: s.org.id, role, content, meta: meta as Record<string, unknown>, createdAt: tick() }).returning();
    return r;
  };

  // Conversation
  let conv: schema.AiMessage["conversationId"] | null = null;
  if (input.conversationId) {
    const [c] = await db
      .select({ id: schema.aiConversations.id })
      .from(schema.aiConversations)
      .where(and(eq(schema.aiConversations.id, input.conversationId), eq(schema.aiConversations.userId, s.user.id)))
      .limit(1);
    conv = c?.id ?? null;
  }
  if (!conv) {
    if (!input.message) {
      yield { type: "error", message: "That conversation no longer exists. Start a new one." };
      return;
    }
    const title = input.message.replace(/\s+/g, " ").trim().slice(0, 60);
    const [c] = await db.insert(schema.aiConversations).values({ orgId: s.org.id, userId: s.user.id, title }).returning({ id: schema.aiConversations.id });
    conv = c.id;
    yield { type: "conversation", id: conv, title };
  }

  const rows = await db.select().from(schema.aiMessages).where(eq(schema.aiMessages.conversationId, conv)).orderBy(asc(schema.aiMessages.createdAt));
  const pending = [...rows].reverse().find((r) => r.role === "assistant" && (r.meta as Meta).pending);
  const history = toChat(rows);

  const runCalls = async function* (calls: ToolCall[]): AsyncGenerator<AssistantEvent> {
    for (const c of calls) {
      const title = toolTitle(c.name);
      yield { type: "tool", id: c.id, name: c.name, title, status: "running" };
      const r = (await callTool(s, c.name, c.args)) as { isError?: boolean; content: { text: string }[] };
      const text = r.content.map((x) => x.text).join("\n").slice(0, MAX_RESULT);
      await save(conv!, "tool", text, { toolCallId: c.id, name: c.name, isError: !!r.isError });
      history.push({ role: "tool", toolCallId: c.id, name: c.name, result: text, isError: !!r.isError });
      yield { type: "tool", id: c.id, name: c.name, title, status: r.isError ? "error" : "done" };
    }
  };

  const decline = async (row: Row, reason: string) => {
    const calls = (row.meta as Meta).toolCalls ?? [];
    for (const c of calls) {
      await save(conv!, "tool", reason, { toolCallId: c.id, name: c.name, isError: false });
      history.push({ role: "tool", toolCallId: c.id, name: c.name, result: reason, isError: false });
    }
    await db.update(schema.aiMessages).set({ meta: { ...(row.meta as Meta), pending: false, decision: "declined" } }).where(eq(schema.aiMessages.id, row.id));
  };

  if (input.confirm) {
    if (!pending) {
      yield { type: "error", message: "There's nothing waiting for your confirmation." };
      return;
    }
    if (input.confirm.approve) {
      await db.update(schema.aiMessages).set({ meta: { ...(pending.meta as Meta), pending: false, decision: "approved" } }).where(eq(schema.aiMessages.id, pending.id));
      yield* runCalls((pending.meta as Meta).toolCalls ?? []);
    } else {
      await decline(pending, "The user pressed Cancel, so this was not done. Don't try again unless they ask.");
    }
  } else if (input.message) {
    if (pending) await decline(pending, "The user didn't confirm this and sent a new message instead, so it was not done.");
    await save(conv, "user", input.message);
    history.push({ role: "user", text: input.message });
  } else {
    yield { type: "error", message: "Type a message first." };
    return;
  }

  const system = systemPrompt(s, cfg.autoAct, await contextLine(s, input.context ?? null));
  const tools = assistantTools();
  const readOnly = new Map(tools.map((t) => [t.name, t.readOnly]));

  // Keep the last 60 messages, starting at a user message so tool results are never orphaned.
  const window = () => {
    let h = history.slice(-60);
    const firstUser = h.findIndex((m) => m.role === "user");
    if (firstUser > 0) h = h.slice(firstUser);
    return h;
  };

  let ai: AiWithBackup = cfg;
  // The chat route may run for 60 seconds in all.
  const stopAt = Date.now() + 52_000;
  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      const { step: r, used } = await runReliably(ai, system, window(), tools, Math.max(8_000, stopAt - Date.now()));
      // Stay with whichever AI answered, so the rest of this reply doesn't wait for the slow one again.
      if (used !== ai) ai = { ...used, backup: null };
      const meta: Meta = { toolCalls: r.toolCalls, raw: r.raw, provider: used.provider, usage: r.usage, model: used.model };
      history.push({ role: "assistant", text: r.text, toolCalls: r.toolCalls, raw: r.raw, provider: used.provider });

      if (r.toolCalls.length === 0) {
        await save(conv, "assistant", r.text || "Done.", meta);
        yield { type: "text", text: r.text || "Done." };
        break;
      }

      const writes = r.toolCalls.filter((c) => readOnly.get(c.name) === false);
      if (writes.length && !cfg.autoAct) {
        const summaries = await Promise.all(writes.map((c) => describe(s, c)));
        await save(conv, "assistant", r.text, { ...meta, pending: true, summaries });
        if (r.text) yield { type: "text", text: r.text };
        yield { type: "confirm", actions: summaries };
        break;
      }

      await save(conv, "assistant", r.text, meta);
      if (r.text) yield { type: "text", text: r.text };
      yield* runCalls(r.toolCalls);

      if (step === MAX_STEPS - 1) {
        const msg = "I stopped after several steps. Tell me what to do next, or ask a narrower question.";
        await save(conv, "assistant", msg);
        yield { type: "text", text: msg };
      }
    }
  } catch (e) {
    const message = e instanceof ProviderError ? e.message : `${targetLabel(cfg)} ran into a problem. Try again.`;
    if (!(e instanceof ProviderError)) console.error("assistant failed", e);
    yield { type: "error", message };
  }
  await db.update(schema.aiConversations).set({ updatedAt: new Date() }).where(eq(schema.aiConversations.id, conv));
  yield { type: "done" };
}
