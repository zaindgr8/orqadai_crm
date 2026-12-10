import "server-only";
import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../db";
import { orgHasAccess } from "../auth";
import { authenticateBearer, type TokenSession } from "../mcp/auth";
import { assistantTools, callTool } from "../mcp/tools";
import { LeadBody } from "./lead-body";

/**
 * Orqad AI CRM REST API (/api/v1/…). Every endpoint runs the same tool as the AI assistant and MCP
 * server, so behaviour and permissions match everywhere.
 *
 * Auth, either header works:
 *   Authorization: Bearer pm_live_…  (company API key: full company access, owners/managers see it)
 *   Authorization: Bearer pm_pat_…   (personal token: that person's access, optionally read-only)
 *   x-api-key: pm_live_… | pm_pat_…
 */

export type ApiSession = TokenSession & { via: "company_key" | "token" };

export async function authenticateApi(req: Request, opts: { allowInactive?: boolean } = {}): Promise<ApiSession | null> {
  const raw = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? req.headers.get("x-api-key")?.trim() ?? null;
  if (!raw) return null;
  if (raw.startsWith("pm_pat_")) {
    const s = await authenticateBearer(`Bearer ${raw}`);
    return s ? { ...s, via: "token" } : null;
  }
  const [org] = await db.select().from(schema.organizations).where(eq(schema.organizations.apiKey, raw)).limit(1);
  if (!org || (!opts.allowInactive && !orgHasAccess(org))) return null;
  // The company key acts with owner-level access. Changes are recorded under the first owner.
  const [owner] = await db
    .select()
    .from(schema.users)
    .where(and(eq(schema.users.orgId, org.id), eq(schema.users.role, "owner"), eq(schema.users.isActive, true)))
    .orderBy(asc(schema.users.createdAt))
    .limit(1);
  if (!owner) return null;
  return { user: { ...owner, name: "Orqad AI CRM API" }, org, team: null, readOnly: false, via: "company_key" };
}

type Route = { method: "GET" | "POST" | "PATCH"; path: string; tool: string; summary: string; tag: string; id?: string; created?: boolean };

/** The endpoint list. ":id" is passed to the tool as the named argument. */
export const ROUTES: Route[] = [
  { method: "GET", path: "leads", tool: "find_leads", tag: "Leads", summary: "List and search leads" },
  { method: "GET", path: "leads/:id", tool: "get_lead", id: "lead_id", tag: "Leads", summary: "Get a lead with its timeline, open tasks and matching listings" },
  { method: "PATCH", path: "leads/:id", tool: "update_lead", id: "lead_id", tag: "Leads", summary: "Edit a lead's contact details or requirement" },
  { method: "POST", path: "leads/:id/status", tool: "update_lead_status", id: "lead_id", tag: "Leads", summary: "Change a lead's status" },
  { method: "POST", path: "leads/:id/assign", tool: "assign_lead", id: "lead_id", tag: "Leads", summary: "Assign a lead to an agent (managers)" },
  { method: "POST", path: "leads/:id/activities", tool: "log_activity", id: "lead_id", tag: "Leads", summary: "Log a call, WhatsApp, email, site visit or note", created: true },
  { method: "GET", path: "tasks", tool: "list_tasks", tag: "Tasks", summary: "List follow-ups: overdue, today, upcoming or all open" },
  { method: "POST", path: "tasks", tool: "schedule_task", tag: "Tasks", summary: "Schedule a call-back, meeting, site visit or follow-up", created: true },
  { method: "POST", path: "tasks/:id/complete", tool: "complete_task", id: "task_id", tag: "Tasks", summary: "Mark a task done" },
  { method: "GET", path: "listings", tool: "find_listings", tag: "Listings", summary: "Search listings" },
  { method: "POST", path: "listings", tool: "create_listing", tag: "Listings", summary: "Add a listing", created: true },
  { method: "POST", path: "listings/:id/status", tool: "set_listing_status", id: "listing_id", tag: "Listings", summary: "Change a listing's status" },
  { method: "GET", path: "projects", tool: "find_projects", tag: "Projects", summary: "Search projects (add include_units=true for units)" },
  { method: "POST", path: "projects", tool: "create_project", tag: "Projects", summary: "Add a project (managers)", created: true },
  { method: "POST", path: "projects/:id/units", tool: "add_unit", id: "project_id", tag: "Projects", summary: "Add a unit to a project (managers)", created: true },
  { method: "POST", path: "units/:id/status", tool: "set_unit_status", id: "unit_id", tag: "Projects", summary: "Set a unit to available, reserved or sold" },
  { method: "GET", path: "pipeline", tool: "pipeline_summary", tag: "Reports", summary: "Pipeline snapshot: leads by status, overdue tasks, today's follow-ups" },
  { method: "GET", path: "reports/performance", tool: "performance_report", tag: "Reports", summary: "Performance by agent and by source for a date range" },
  { method: "GET", path: "team", tool: "list_team", tag: "Team", summary: "List team members" },
  { method: "POST", path: "team/targets", tool: "set_target", tag: "Team", summary: "Set an agent's monthly target (managers)" },
];

const err = (status: number, error: string) => NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });
const UNAUTHORIZED = "Send your Orqad AI CRM API key as 'Authorization: Bearer <key>'. Find it in Orqad AI CRM → Settings → Orqad AI CRM API.";

function match(path: string[]) {
  return ROUTES.map((r) => {
    const parts = r.path.split("/");
    if (parts.length !== path.length) return null;
    let id: string | undefined;
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] === ":id") id = path[i];
      else if (parts[i] !== path[i]) return null;
    }
    return { route: r, id };
  }).filter((x): x is { route: Route; id: string | undefined } => !!x);
}

/** Query strings are text; turn them into the numbers and true/false the tool expects. */
function coerce(schemaJson: Record<string, unknown>, params: URLSearchParams) {
  const props = (schemaJson.properties ?? {}) as Record<string, { type?: string | string[] }>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of params) {
    const t = props[k]?.type;
    const type = Array.isArray(t) ? t.find((x) => x !== "null") : t;
    out[k] = type === "integer" || type === "number" ? Number(v) : type === "boolean" ? v === "true" || v === "1" : v;
  }
  return out;
}

export async function handleRest(req: Request, path: string[]) {
  const method = req.method.toUpperCase();
  if (method === "GET" && path.length === 1 && path[0] === "openapi.json") return NextResponse.json(openApi(new URL(req.url).origin));

  const found = match(path);
  if (found.length === 0) return err(404, `No endpoint at /api/v1/${path.join("/")}. See /api/v1/openapi.json for the list.`);
  const hit = found.find((f) => f.route.method === method);
  if (!hit) return NextResponse.json({ error: `Use ${found.map((f) => f.route.method).join(" or ")} for this endpoint.` }, { status: 405, headers: { Allow: found.map((f) => f.route.method).join(", ") } });

  const session = await authenticateApi(req);
  if (!session) return err(401, UNAUTHORIZED);
  const tool = assistantTools().find((t) => t.name === hit.route.tool)!;
  if (session.readOnly && !tool.readOnly) return err(403, "This token is read-only, so it can't change data. Create a read-and-write token in Settings.");

  let args: Record<string, unknown>;
  if (method === "GET") args = coerce(tool.schema, new URL(req.url).searchParams);
  else {
    const body = await req.json().catch(() => undefined);
    if (body !== undefined && (typeof body !== "object" || body === null || Array.isArray(body))) return err(400, "The body must be a JSON object.");
    args = (body as Record<string, unknown>) ?? {};
  }
  if (hit.route.id && hit.id) {
    if (!/^[0-9a-f-]{36}$/i.test(hit.id)) return err(404, "Not found.");
    args[hit.route.id] = hit.id;
  }

  const r = (await callTool(session, tool.name, args)) as { isError?: boolean; content: { text: string }[] };
  const text = r.content.map((c) => c.text).join("\n");
  if (r.isError) {
    const status = /not found|no active team member/i.test(text) ? 404 : /only owners|managers only|isn't yours|don't have access|read-only/i.test(text) ? 403 : 400;
    return err(status, text);
  }
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* plain text result */
  }
  return NextResponse.json(data, { status: hit.route.created ? 201 : 200, headers: { "cache-control": "no-store" } });
}

/* ---------- OpenAPI 3.1 description, built from the same tool schemas ---------- */

export function openApi(origin: string) {
  const tools = new Map(assistantTools().map((t) => [t.name, t]));
  const errorRef = { $ref: "#/components/schemas/Error" };
  const errors = {
    "400": { description: "The request isn't valid. The message says what to fix.", content: { "application/json": { schema: errorRef } } },
    "401": { description: "Missing or wrong API key.", content: { "application/json": { schema: errorRef } } },
    "403": { description: "Not allowed for this key or person.", content: { "application/json": { schema: errorRef } } },
    "404": { description: "Not found, or not visible to this key.", content: { "application/json": { schema: errorRef } } },
  };
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of ROUTES) {
    const t = tools.get(r.tool)!;
    const p = `/api/v1/${r.path.replace(":id", "{id}")}`;
    const props = { ...((t.schema.properties ?? {}) as Record<string, unknown>) };
    const required = ((t.schema.required ?? []) as string[]).filter((k) => k !== r.id);
    if (r.id) delete props[r.id];
    const op: Record<string, unknown> = {
      operationId: t.name,
      summary: r.summary,
      description: t.description,
      tags: [r.tag],
      responses: { [r.created ? "201" : "200"]: { description: "Done", content: { "application/json": { schema: { type: "object" } } } }, ...errors },
    };
    const params: unknown[] = r.id ? [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }] : [];
    if (r.method === "GET") params.push(...Object.entries(props).map(([name, s]) => ({ name, in: "query", required: required.includes(name), schema: s })));
    else op.requestBody = { required: required.length > 0, content: { "application/json": { schema: { type: "object", properties: props, required, additionalProperties: false } } } };
    if (params.length) op.parameters = params;
    (paths[p] ??= {})[r.method.toLowerCase()] = op;
  }
  const { $schema: _s, ...leadBody } = z.toJSONSchema(LeadBody, { io: "input" }) as Record<string, unknown>;
  void _s;
  (paths["/api/v1/leads"] ??= {}).post = {
    operationId: "create_lead",
    summary: "Add a lead (website forms, portals, Zapier). Duplicates are merged into the open lead.",
    tags: ["Leads"],
    requestBody: { required: true, content: { "application/json": { schema: leadBody } } },
    responses: {
      "201": { description: "New lead", content: { "application/json": { schema: { type: "object" } } } },
      "200": { description: "Merged into an existing open lead (duplicate: true)", content: { "application/json": { schema: { type: "object" } } } },
      ...errors,
    },
  };
  return {
    openapi: "3.1.0",
    info: {
      title: "Orqad AI CRM API",
      version: "1.0.0",
      description:
        "Read and change your Orqad AI CRM data: leads, tasks, listings, projects, pipeline, reports and team. Times are Dubai time (UTC+4), money is AED. Lead statuses: new, follow_up, qualified, site_visit, negotiating, closed, lost.",
    },
    servers: [{ url: origin }],
    security: [{ bearer: [] }, { apiKey: [] }],
    components: {
      securitySchemes: {
        bearer: { type: "http", scheme: "bearer", description: "Company API key (pm_live_…) or personal token (pm_pat_…)" },
        apiKey: { type: "apiKey", in: "header", name: "x-api-key" },
      },
      schemas: { Error: { type: "object", properties: { error: { type: "string" } }, required: ["error"] } },
    },
    paths,
  };
}
