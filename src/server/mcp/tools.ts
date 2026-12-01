import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lt, lte, notInArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../db";
import { canManage } from "../auth";
import { leadScope } from "../leads/access";
import { ingestLead } from "../leads/core";
import { loadReport } from "../reports";
import { LOST_REASON_LABELS, SOURCE_LABELS, STATUS_LABELS, TASK_TYPE_LABELS } from "@/lib/labels";
import type { McpSession } from "./auth";

/* ---------- shared helpers ---------- */

const DUBAI = 4 * 3_600_000;
const DAY = 86_400_000;

/** Plain status words the assistant can use, mapped to stored values. */
const STATUS_WORDS = {
  new: "new",
  follow_up: "contacted",
  qualified: "qualified",
  site_visit: "viewing",
  negotiating: "negotiation",
  closed: "won",
  lost: "lost",
} as const satisfies Record<string, schema.LeadStatus>;
const statusWord = (s: schema.LeadStatus) => (Object.entries(STATUS_WORDS).find(([, v]) => v === s)?.[0] ?? s) as keyof typeof STATUS_WORDS;

const dubaiDate = (d: Date | null) => (d ? new Date(d.getTime() + DUBAI).toISOString().slice(0, 16).replace("T", " ") + " (Dubai)" : null);

/** "2026-12-03", "2026-12-03 16:00" or full ISO. Times without a zone are Dubai time. */
function parseWhen(v: string, endOfDay = false): Date {
  const s = v.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(`${s}T${endOfDay ? "23:59:59" : "00:00:00"}+04:00`);
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(s)) return new Date(`${s.replace(" ", "T")}+04:00`);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) throw new ToolError(`Could not read the date "${v}". Use YYYY-MM-DD or YYYY-MM-DD HH:mm (Dubai time).`);
  return d;
}

class ToolError extends Error {}

function leadSummary(l: schema.Lead, agent?: string | null) {
  return {
    lead_id: l.id,
    name: l.name,
    phone: l.phone ? `+${l.phone}` : null,
    email: l.email,
    status: statusWord(l.status),
    lost_reason: l.lostReason ? LOST_REASON_LABELS[l.lostReason] : undefined,
    source: SOURCE_LABELS[l.source],
    looking_to: l.purpose,
    property_type: l.propertyType,
    area: l.area,
    bedrooms: l.bedrooms,
    budget_min_aed: l.budgetMin,
    budget_max_aed: l.budgetMax,
    score: l.score,
    agent: agent ?? undefined,
    created: dubaiDate(l.createdAt),
    first_call: dubaiDate(l.firstResponseAt),
    last_activity: dubaiDate(l.lastActivityAt),
  };
}

async function accessibleLead(s: McpSession, leadId: string) {
  const [lead] = await db.select().from(schema.leads).where(and(leadScope(s), eq(schema.leads.id, leadId))).limit(1);
  if (!lead) throw new ToolError("Lead not found, or you don't have access to it.");
  return lead;
}

async function findMember(s: McpSession, who: string) {
  const isId = /^[0-9a-f-]{36}$/i.test(who);
  const rows = await db
    .select({ id: schema.users.id, name: schema.users.name })
    .from(schema.users)
    .where(and(eq(schema.users.orgId, s.org.id), eq(schema.users.isActive, true), isId ? eq(schema.users.id, who) : ilike(schema.users.name, `%${who}%`)))
    .limit(3);
  if (rows.length === 0) throw new ToolError(`No active team member matches "${who}". Use list_team to see names.`);
  if (rows.length > 1) throw new ToolError(`"${who}" matches several people: ${rows.map((r) => r.name).join(", ")}. Be more specific.`);
  return rows[0];
}

/* ---------- tool definitions ---------- */

type Tool = {
  name: string;
  title: string;
  description: string;
  input: z.ZodObject;
  readOnly: boolean;
  run: (s: McpSession, args: never) => Promise<unknown>;
};

const statusEnum = z.enum(Object.keys(STATUS_WORDS) as [keyof typeof STATUS_WORDS, ...(keyof typeof STATUS_WORDS)[]]);
const sourceEnum = z.enum(schema.leadSourceEnum.enumValues);
const taskTypeEnum = z.enum(["call", "callback", "meeting", "site_visit", "follow_up", "other"]);

const tools: Tool[] = [
  {
    name: "find_leads",
    title: "Find leads",
    description:
      "Search the CRM's leads. Filter by text (name, phone, email, area), status, source, agent, creation dates, leads not called yet, or leads with no activity for N days. Agents only see their own leads; owners and managers see the whole company.",
    readOnly: true,
    input: z.object({
      query: z.string().optional().describe("Free text: name, phone, email or area"),
      status: statusEnum.optional(),
      source: sourceEnum.optional(),
      agent: z.string().optional().describe("Agent name (managers only)"),
      created_from: z.string().optional().describe("YYYY-MM-DD, Dubai time"),
      created_to: z.string().optional().describe("YYYY-MM-DD, Dubai time"),
      not_called_yet: z.boolean().optional().describe("Only new leads nobody has called"),
      no_activity_for_days: z.number().int().min(1).max(365).optional().describe("Open leads with no activity for at least this many days"),
      limit: z.number().int().min(1).max(100).default(20),
    }),
    run: async (s, a: { query?: string; status?: keyof typeof STATUS_WORDS; source?: schema.LeadSource; agent?: string; created_from?: string; created_to?: string; not_called_yet?: boolean; no_activity_for_days?: number; limit: number }) => {
      const L = schema.leads;
      const agentId = a.agent && canManage(s.user.role) ? (await findMember(s, a.agent)).id : null;
      const q = a.query?.trim();
      const digits = q?.replace(/\D/g, "");
      const where = and(
        leadScope(s),
        a.status ? eq(L.status, STATUS_WORDS[a.status]) : undefined,
        a.source ? eq(L.source, a.source) : undefined,
        agentId ? eq(L.assignedToId, agentId) : undefined,
        a.created_from ? gte(L.createdAt, parseWhen(a.created_from)) : undefined,
        a.created_to ? lte(L.createdAt, parseWhen(a.created_to, true)) : undefined,
        a.not_called_yet ? and(eq(L.status, "new"), isNull(L.firstResponseAt)) : undefined,
        a.no_activity_for_days ? and(notInArray(L.status, ["won", "lost"]), lt(L.lastActivityAt, new Date(Date.now() - a.no_activity_for_days * DAY))) : undefined,
        q
          ? or(ilike(L.name, `%${q}%`), ilike(L.email, `%${q}%`), ilike(L.area, `%${q}%`), digits && digits.length >= 4 ? ilike(L.phone, `%${digits}%`) : undefined)
          : undefined,
      );
      const rows = await db
        .select({ lead: L, agent: schema.users.name })
        .from(L)
        .leftJoin(schema.users, eq(schema.users.id, L.assignedToId))
        .where(where)
        .orderBy(desc(L.score), desc(L.createdAt))
        .limit(a.limit);
      const [{ total }] = await db.select({ total: sql<number>`count(*)`.mapWith(Number) }).from(L).where(where);
      return { total_matching: total, showing: rows.length, leads: rows.map((r) => leadSummary(r.lead, r.agent)) };
    },
  },
  {
    name: "get_lead",
    title: "Get a lead",
    description: "Full details of one lead: requirement, budget, status, agent, the latest timeline (calls, WhatsApp, site visits, notes), open tasks, and live listings that match.",
    readOnly: true,
    input: z.object({ lead_id: z.uuid() }),
    run: async (s, a: { lead_id: string }) => {
      const lead = await accessibleLead(s, a.lead_id);
      const [agent] = lead.assignedToId ? await db.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, lead.assignedToId)) : [];
      const [timeline, tasks, matches] = await Promise.all([
        db
          .select({ a: schema.activities, by: schema.users.name })
          .from(schema.activities)
          .leftJoin(schema.users, eq(schema.users.id, schema.activities.userId))
          .where(eq(schema.activities.leadId, lead.id))
          .orderBy(desc(schema.activities.createdAt))
          .limit(15),
        db.select().from(schema.tasks).where(and(eq(schema.tasks.leadId, lead.id), eq(schema.tasks.done, false))).orderBy(asc(schema.tasks.dueAt)),
        db
          .select()
          .from(schema.listings)
          .where(
            and(
              eq(schema.listings.orgId, s.org.id),
              eq(schema.listings.status, "live"),
              eq(schema.listings.purpose, lead.purpose === "rent" ? "rent" : "sale"),
              lead.area ? ilike(schema.listings.area, `%${lead.area}%`) : undefined,
              lead.budgetMax ? lte(schema.listings.price, Math.round(lead.budgetMax * 1.1)) : undefined,
            ),
          )
          .limit(5),
      ]);
      return {
        ...leadSummary(lead, agent?.name),
        message: lead.message,
        timeline: timeline.map(({ a: t, by }) => ({ when: dubaiDate(t.createdAt), type: t.type === "viewing" ? "site_visit" : t.type, by: by ?? "System", notes: t.body ?? undefined })),
        open_tasks: tasks.map((t) => ({ task_id: t.id, type: TASK_TYPE_LABELS[t.type], title: t.title, due: dubaiDate(t.dueAt), priority: t.priority, overdue: t.dueAt < new Date() })),
        matching_listings: matches.map((m) => ({ ref: m.ref, title: m.title, area: m.area, bedrooms: m.bedrooms, price_aed: m.price })),
      };
    },
  },
  {
    name: "list_tasks",
    title: "List tasks and follow-ups",
    description: "Open follow-ups, call-backs, meetings and site visits. Choose overdue, today, upcoming (next 7 days) or all open. Agents see their own; managers can include the whole team.",
    readOnly: true,
    input: z.object({
      when: z.enum(["overdue", "today", "upcoming", "all_open"]).default("today"),
      type: taskTypeEnum.optional(),
      whole_team: z.boolean().default(false).describe("Managers only: include every agent's tasks"),
      limit: z.number().int().min(1).max(100).default(30),
    }),
    run: async (s, a: { when: "overdue" | "today" | "upcoming" | "all_open"; type?: schema.TaskType; whole_team: boolean; limit: number }) => {
      const T = schema.tasks;
      const now = Date.now();
      const startToday = Math.floor((now + DUBAI) / DAY) * DAY - DUBAI;
      const range =
        a.when === "overdue"
          ? lt(T.dueAt, new Date(now))
          : a.when === "today"
            ? and(gte(T.dueAt, new Date(startToday)), lt(T.dueAt, new Date(startToday + DAY)))
            : a.when === "upcoming"
              ? and(gte(T.dueAt, new Date(now)), lt(T.dueAt, new Date(now + 7 * DAY)))
              : undefined;
      const team = a.whole_team && canManage(s.user.role);
      const rows = await db
        .select({ t: T, lead: schema.leads.name, agent: schema.users.name })
        .from(T)
        .leftJoin(schema.leads, eq(schema.leads.id, T.leadId))
        .leftJoin(schema.users, eq(schema.users.id, T.assignedToId))
        .where(and(eq(T.orgId, s.org.id), eq(T.done, false), team ? undefined : eq(T.assignedToId, s.user.id), range, a.type ? eq(T.type, a.type) : undefined))
        .orderBy(asc(T.dueAt))
        .limit(a.limit);
      return {
        count: rows.length,
        tasks: rows.map(({ t, lead, agent }) => ({ task_id: t.id, type: TASK_TYPE_LABELS[t.type], title: t.title, lead, lead_id: t.leadId, agent, due: dubaiDate(t.dueAt), priority: t.priority, overdue: t.dueAt.getTime() < now })),
      };
    },
  },
  {
    name: "pipeline_summary",
    title: "Pipeline summary",
    description: "A quick snapshot: open leads by status, leads not called yet, leads with no follow-up in 3 days, unassigned leads, overdue tasks, and site visits / meetings / call-backs booked for the next 7 days.",
    readOnly: true,
    input: z.object({}),
    run: async (s) => {
      const L = schema.leads;
      const T = schema.tasks;
      const now = new Date();
      const in7 = new Date(Date.now() + 7 * DAY);
      const taskOwner = canManage(s.user.role) ? undefined : eq(T.assignedToId, s.user.id);
      const [byStatus, [snap], [tasks]] = await Promise.all([
        db.select({ status: L.status, n: sql<number>`count(*)`.mapWith(Number) }).from(L).where(leadScope(s)).groupBy(L.status),
        db
          .select({
            not_called_yet: sql<number>`count(*) filter (where ${L.status} = 'new' and ${L.firstResponseAt} is null)`.mapWith(Number),
            no_follow_up_3_days: sql<number>`count(*) filter (where ${L.status} not in ('won','lost') and ${L.lastActivityAt} < now() - interval '3 days')`.mapWith(Number),
            unassigned: sql<number>`count(*) filter (where ${L.assignedToId} is null and ${L.status} not in ('won','lost'))`.mapWith(Number),
          })
          .from(L)
          .where(leadScope(s)),
        db
          .select({
            overdue: sql<number>`count(*) filter (where ${T.dueAt} < ${now.toISOString()}::timestamptz)`.mapWith(Number),
            site_visits_next_7_days: sql<number>`count(*) filter (where ${T.type} = 'site_visit' and ${T.dueAt} between ${now.toISOString()}::timestamptz and ${in7.toISOString()}::timestamptz)`.mapWith(Number),
            meetings_next_7_days: sql<number>`count(*) filter (where ${T.type} = 'meeting' and ${T.dueAt} between ${now.toISOString()}::timestamptz and ${in7.toISOString()}::timestamptz)`.mapWith(Number),
            callbacks_next_7_days: sql<number>`count(*) filter (where ${T.type} in ('call','callback') and ${T.dueAt} between ${now.toISOString()}::timestamptz and ${in7.toISOString()}::timestamptz)`.mapWith(Number),
          })
          .from(T)
          .where(and(eq(T.orgId, s.org.id), eq(T.done, false), taskOwner)),
      ]);
      return {
        company: s.org.name,
        viewing_as: `${s.user.name} (${s.user.role})`,
        leads_by_status: Object.fromEntries(byStatus.map((r) => [statusWord(r.status), r.n])),
        ...snap,
        ...tasks,
      };
    },
  },
  {
    name: "performance_report",
    title: "Performance report",
    description: "Leads, call-back rate, calls, site visits, closed and lost deals for a date range, broken down by agent and by source, plus lost reasons. Defaults to the last 30 days. Agents get their own numbers.",
    readOnly: true,
    input: z.object({
      from: z.string().optional().describe("YYYY-MM-DD (default: 30 days ago)"),
      to: z.string().optional().describe("YYYY-MM-DD (default: today)"),
      agent: z.string().optional().describe("Agent name, managers only"),
      source: sourceEnum.optional(),
    }),
    run: async (s, a: { from?: string; to?: string; agent?: string; source?: schema.LeadSource }) => {
      const to = a.to ? parseWhen(a.to, true) : new Date();
      const from = a.from ? parseWhen(a.from) : new Date(to.getTime() - 30 * DAY);
      const agentId = a.agent && canManage(s.user.role) ? (await findMember(s, a.agent)).id : canManage(s.user.role) ? null : s.user.id;
      const r = await loadReport(s, { from, to, agentId, source: a.source ?? null });
      const pct = (x: number, y: number) => (y ? Math.round((x / y) * 100) : 0);
      return {
        period: { from: dubaiDate(from), to: dubaiDate(to) },
        totals: { leads: r.totals.leads, called_back_pct: pct(r.totals.called, r.totals.leads), calls_logged: r.totals.calls, site_visits_logged: r.totals.siteVisits, closed: r.totals.closed, lost: r.totals.lost },
        by_agent: r.byAgent.map((x) => ({ agent: x.name ?? "Unassigned", leads: x.leads, called_back_pct: pct(x.called, x.leads), calls: x.calls, site_visits: x.siteVisits, closed: x.closed, lost: x.lost, avg_minutes_to_first_call: x.avgResp == null ? null : Math.round(x.avgResp / 60) })),
        by_source: r.bySource.map((x) => ({ source: SOURCE_LABELS[x.source], leads: x.leads, reached_site_visit: x.visited, closed: x.closed, conversion_pct: pct(x.closed, x.leads) })),
        lost_reasons: r.byLost.map((x) => ({ reason: x.reason ? LOST_REASON_LABELS[x.reason] : "Not given", leads: x.n })),
      };
    },
  },
  {
    name: "find_listings",
    title: "Find listings",
    description: "Search the company's property listings by text, area, sale or rent, bedrooms, maximum price and status (default: live).",
    readOnly: true,
    input: z.object({
      query: z.string().optional(),
      area: z.string().optional(),
      purpose: z.enum(["sale", "rent"]).optional(),
      bedrooms: z.number().int().min(0).optional(),
      max_price_aed: z.number().int().positive().optional(),
      status: z.enum(schema.listingStatusEnum.enumValues).default("live"),
      limit: z.number().int().min(1).max(50).default(15),
    }),
    run: async (s, a: { query?: string; area?: string; purpose?: "sale" | "rent"; bedrooms?: number; max_price_aed?: number; status: schema.ListingStatus; limit: number }) => {
      const Li = schema.listings;
      const rows = await db
        .select({ l: Li, agent: schema.users.name })
        .from(Li)
        .leftJoin(schema.users, eq(schema.users.id, Li.agentId))
        .where(
          and(
            eq(Li.orgId, s.org.id),
            eq(Li.status, a.status),
            a.purpose ? eq(Li.purpose, a.purpose) : undefined,
            a.area ? ilike(Li.area, `%${a.area}%`) : undefined,
            a.bedrooms != null ? eq(Li.bedrooms, a.bedrooms) : undefined,
            a.max_price_aed ? lte(Li.price, a.max_price_aed) : undefined,
            a.query ? or(ilike(Li.title, `%${a.query}%`), ilike(Li.building, `%${a.query}%`), ilike(Li.ref, `%${a.query}%`), ilike(Li.description, `%${a.query}%`)) : undefined,
          ),
        )
        .orderBy(desc(Li.updatedAt))
        .limit(a.limit);
      return rows.map(({ l, agent }) => ({ ref: l.ref, title: l.title, for: l.purpose, status: l.status, type: l.propertyType, area: l.area, building: l.building, bedrooms: l.bedrooms, size_sqft: l.sizeSqft, price_aed: l.price, permit: l.permitNumber, agent }));
    },
  },
  {
    name: "find_projects",
    title: "Find projects",
    description: "Off-plan and ready developer projects the company sells, with unit availability (available / reserved / sold) and starting prices.",
    readOnly: true,
    input: z.object({ query: z.string().optional(), area: z.string().optional(), include_units: z.boolean().default(false) }),
    run: async (s, a: { query?: string; area?: string; include_units: boolean }) => {
      const P = schema.projects;
      const projects = await db
        .select()
        .from(P)
        .where(and(eq(P.orgId, s.org.id), a.area ? ilike(P.area, `%${a.area}%`) : undefined, a.query ? or(ilike(P.name, `%${a.query}%`), ilike(P.developer, `%${a.query}%`)) : undefined))
        .limit(20);
      const units = projects.length ? await db.select().from(schema.units).where(inArray(schema.units.projectId, projects.map((p) => p.id))) : [];
      return projects.map((p) => {
        const mine = units.filter((u) => u.projectId === p.id);
        return {
          name: p.name,
          developer: p.developer,
          area: p.area,
          stage: p.status,
          handover: p.handover,
          payment_plan: p.paymentPlan,
          starting_price_aed: p.startingPrice,
          units: { available: mine.filter((u) => u.status === "available").length, reserved: mine.filter((u) => u.status === "reserved").length, sold: mine.filter((u) => u.status === "sold").length },
          available_units: a.include_units ? mine.filter((u) => u.status === "available").map((u) => ({ unit: u.unitNo, type: u.unitType, bedrooms: u.bedrooms, size_sqft: u.sizeSqft, price_aed: u.price })) : undefined,
        };
      });
    },
  },
  {
    name: "list_team",
    title: "List team",
    description: "The company's active team members with their roles and how many open leads each has.",
    readOnly: true,
    input: z.object({}),
    run: async (s) =>
      db
        .select({
          name: schema.users.name,
          role: schema.users.role,
          gets_new_leads: schema.users.receivesLeads,
          open_leads: sql<number>`(select count(*) from leads l where l.assigned_to_id = users.id and l.status not in ('won','lost'))`.mapWith(Number),
        })
        .from(schema.users)
        .where(and(eq(schema.users.orgId, s.org.id), eq(schema.users.isActive, true)))
        .orderBy(asc(schema.users.name)),
  },

  /* ----- actions ----- */
  {
    name: "log_activity",
    title: "Log a call, message or site visit",
    description: "Record something that happened with a lead: a call, WhatsApp, email, site visit or note. A new lead moves to follow-up automatically when you log contact.",
    readOnly: false,
    input: z.object({ lead_id: z.uuid(), type: z.enum(["call", "whatsapp", "email", "site_visit", "note"]), notes: z.string().min(1).max(5000) }),
    run: async (s, a: { lead_id: string; type: "call" | "whatsapp" | "email" | "site_visit" | "note"; notes: string }) => {
      const lead = await accessibleLead(s, a.lead_id);
      const type = a.type === "site_visit" ? "viewing" : a.type;
      const now = new Date();
      const contact = type !== "note";
      await db.transaction(async (tx) => {
        await tx.insert(schema.activities).values({ orgId: s.org.id, leadId: lead.id, userId: s.user.id, type, body: a.notes, meta: { via: "assistant" } });
        await tx
          .update(schema.leads)
          .set({
            lastActivityAt: now,
            updatedAt: now,
            firstResponseAt: lead.firstResponseAt ?? (contact ? now : null),
            status: contact && lead.status === "new" ? "contacted" : lead.status,
          })
          .where(eq(schema.leads.id, lead.id));
      });
      return { ok: true, lead: lead.name, logged: a.type, status_now: contact && lead.status === "new" ? "follow_up" : statusWord(lead.status) };
    },
  },
  {
    name: "schedule_task",
    title: "Schedule a follow-up, call-back, meeting or site visit",
    description: "Create a task with a due time (Dubai time). Linked to a lead if lead_id is given; it is assigned to the lead's agent (or to you).",
    readOnly: false,
    input: z.object({
      lead_id: z.uuid().optional(),
      type: taskTypeEnum,
      title: z.string().min(1).max(300),
      due: z.string().describe("YYYY-MM-DD HH:mm in Dubai time, or ISO 8601"),
      priority: z.enum(["high", "medium", "low"]).default("medium"),
    }),
    run: async (s, a: { lead_id?: string; type: schema.TaskType; title: string; due: string; priority: schema.Priority }) => {
      const lead = a.lead_id ? await accessibleLead(s, a.lead_id) : null;
      const dueAt = parseWhen(a.due);
      const [t] = await db
        .insert(schema.tasks)
        .values({ orgId: s.org.id, leadId: lead?.id ?? null, assignedToId: lead?.assignedToId ?? s.user.id, title: a.title, type: a.type, priority: a.priority, dueAt })
        .returning({ id: schema.tasks.id });
      return { ok: true, task_id: t.id, type: TASK_TYPE_LABELS[a.type], due: dubaiDate(dueAt), lead: lead?.name };
    },
  },
  {
    name: "complete_task",
    title: "Mark a task done",
    description: "Mark one of your tasks (or, for managers, any team task) as done.",
    readOnly: false,
    input: z.object({ task_id: z.uuid() }),
    run: async (s, a: { task_id: string }) => {
      const owner = canManage(s.user.role) ? undefined : eq(schema.tasks.assignedToId, s.user.id);
      const [t] = await db
        .update(schema.tasks)
        .set({ done: true, completedAt: new Date() })
        .where(and(eq(schema.tasks.id, a.task_id), eq(schema.tasks.orgId, s.org.id), owner))
        .returning({ title: schema.tasks.title });
      if (!t) throw new ToolError("Task not found, or it isn't yours.");
      return { ok: true, done: t.title };
    },
  },
  {
    name: "update_lead_status",
    title: "Change a lead's status",
    description: "Move a lead to new, follow_up, qualified, site_visit, negotiating, closed or lost. When marking lost, give a lost_reason.",
    readOnly: false,
    input: z.object({ lead_id: z.uuid(), status: statusEnum, lost_reason: z.enum(schema.lostReasonEnum.enumValues).optional() }),
    run: async (s, a: { lead_id: string; status: keyof typeof STATUS_WORDS; lost_reason?: schema.LostReason }) => {
      const lead = await accessibleLead(s, a.lead_id);
      const status = STATUS_WORDS[a.status];
      const lostReason = status === "lost" ? (a.lost_reason ?? "other") : null;
      await db.transaction(async (tx) => {
        await tx
          .update(schema.leads)
          .set({ status, lostReason, updatedAt: new Date(), lastActivityAt: new Date(), firstResponseAt: lead.firstResponseAt ?? (status !== "new" ? new Date() : null) })
          .where(eq(schema.leads.id, lead.id));
        await tx.insert(schema.activities).values({
          orgId: s.org.id,
          leadId: lead.id,
          userId: s.user.id,
          type: "status_change",
          meta: { from: lead.status, to: status, via: "assistant", ...(lostReason ? { lostReason } : {}) },
        });
      });
      return { ok: true, lead: lead.name, from: STATUS_LABELS[lead.status], to: STATUS_LABELS[status], lost_reason: lostReason ? LOST_REASON_LABELS[lostReason] : undefined };
    },
  },
  {
    name: "assign_lead",
    title: "Assign a lead to an agent",
    description: "Owners and managers only. Give a lead to a team member by name. The agent gets a notification.",
    readOnly: false,
    input: z.object({ lead_id: z.uuid(), agent: z.string().describe("Agent name or id") }),
    run: async (s, a: { lead_id: string; agent: string }) => {
      if (!canManage(s.user.role)) throw new ToolError("Only owners and managers can reassign leads.");
      const lead = await accessibleLead(s, a.lead_id);
      const agent = await findMember(s, a.agent);
      if (agent.id === lead.assignedToId) return { ok: true, note: `${lead.name} is already with ${agent.name}.` };
      await db.transaction(async (tx) => {
        await tx.update(schema.leads).set({ assignedToId: agent.id, updatedAt: new Date() }).where(eq(schema.leads.id, lead.id));
        await tx.insert(schema.activities).values({ orgId: s.org.id, leadId: lead.id, userId: s.user.id, type: "assignment", meta: { fromUserId: lead.assignedToId, toUserId: agent.id, auto: false, via: "assistant" } });
        if (agent.id !== s.user.id) {
          await tx.insert(schema.notifications).values({ orgId: s.org.id, userId: agent.id, type: "assigned", leadId: lead.id, title: `${s.user.name} assigned you ${lead.name}`, body: lead.area ? `Looking in ${lead.area}` : null });
        }
      });
      return { ok: true, lead: lead.name, now_with: agent.name };
    },
  },
  {
    name: "create_lead",
    title: "Add a lead",
    description: "Add a new lead. Duplicates (same phone or email as an open lead) are merged automatically. Managers may name an agent; otherwise round-robin assignment applies (agents' leads stay with them).",
    readOnly: false,
    input: z.object({
      name: z.string().min(1).max(200),
      phone: z.string().max(40).optional(),
      email: z.email().optional(),
      source: sourceEnum.default("other"),
      looking_to: z.enum(schema.purposeEnum.enumValues).default("buy"),
      property_type: z.string().max(60).optional(),
      area: z.string().max(120).optional(),
      bedrooms: z.number().int().min(0).max(20).optional(),
      budget_min_aed: z.number().int().min(0).optional(),
      budget_max_aed: z.number().int().min(0).optional(),
      notes: z.string().max(5000).optional(),
      agent: z.string().optional().describe("Managers only: agent name"),
    }),
    run: async (
      s,
      a: { name: string; phone?: string; email?: string; source: schema.LeadSource; looking_to: schema.Purpose; property_type?: string; area?: string; bedrooms?: number; budget_min_aed?: number; budget_max_aed?: number; notes?: string; agent?: string },
    ) => {
      if (!a.phone && !a.email) throw new ToolError("Give a phone number or an email.");
      const assignedToId = canManage(s.user.role) ? (a.agent ? (await findMember(s, a.agent)).id : null) : s.user.id;
      const r = await ingestLead(
        db,
        s.org.id,
        { name: a.name, phone: a.phone, email: a.email, source: a.source, purpose: a.looking_to, propertyType: a.property_type, area: a.area, bedrooms: a.bedrooms, budgetMin: a.budget_min_aed, budgetMax: a.budget_max_aed, message: a.notes, assignedToId },
        s.user.id,
      );
      const [agent] = r.assignedToId ? await db.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, r.assignedToId)) : [];
      return { ok: true, lead_id: r.leadId, merged_into_existing_lead: r.duplicate, agent: agent?.name ?? "Unassigned" };
    },
  },
];

/* ---------- MCP plumbing ---------- */

export function listTools() {
  return tools.map((t) => {
    const { $schema: _ignored, ...inputSchema } = z.toJSONSchema(t.input, { io: "input" }) as Record<string, unknown>;
    void _ignored;
    return {
      name: t.name,
      title: t.title,
      description: t.description,
      inputSchema,
      annotations: { title: t.title, readOnlyHint: t.readOnly, destructiveHint: false, idempotentHint: t.readOnly, openWorldHint: false },
    };
  });
}

export async function callTool(s: McpSession, name: string, args: unknown) {
  const tool = tools.find((t) => t.name === name);
  if (!tool) return { isError: true, content: [{ type: "text", text: `Unknown tool: ${name}` }] };
  const parsed = tool.input.safeParse(args ?? {});
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
    return { isError: true, content: [{ type: "text", text: `Invalid input. ${msg}` }] };
  }
  try {
    const result = await tool.run(s, parsed.data as never);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  } catch (e) {
    if (e instanceof ToolError) return { isError: true, content: [{ type: "text", text: e.message }] };
    console.error(`MCP tool ${name} failed`, e);
    return { isError: true, content: [{ type: "text", text: "Something went wrong running this tool. Try again or narrow the request." }] };
  }
}

/** Used by the MCP route to describe the server. */
export const SERVER_INSTRUCTIONS =
  "PropMate is a real estate CRM for UAE brokerages. Use find_leads, get_lead, list_tasks, pipeline_summary and performance_report to answer questions; use log_activity, schedule_task, update_lead_status, assign_lead, complete_task and create_lead to act. Times are Dubai time (UTC+4) and money is AED. Lead statuses: new, follow_up, qualified, site_visit, negotiating, closed, lost. Confirm with the user before changing data.";

