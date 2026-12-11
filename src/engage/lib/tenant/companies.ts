import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { orgHasAccess } from "@/server/auth";
import { workspaceFor, type UserRow } from "../auth/link";
import type { ModuleKey } from "../auth/modules";
import { q, sb, supabaseConfigured } from "../supabase";
import { workspaceSummaries } from "./onboarding";
import type { WorkspaceSummary } from "./types";
import { getWorkspace, listWorkspaces, updateWorkspace } from "./workspaces";

// Orqad AI's admin panel decides what a company gets; this keeps its Engage workspace in step.

const AUTO_LISTING = "proptech_auto_listing";

/** Every Engage workspace: by company, and those from before the CRM that belong to none. Null when Engage can't be reached. */
export async function engageByCompany(): Promise<{ byOrg: Map<string, WorkspaceSummary>; unlinked: WorkspaceSummary[] } | null> {
  if (!supabaseConfigured) return null;
  try {
    const all = await workspaceSummaries();
    const byOrg = new Map<string, WorkspaceSummary>();
    const unlinked: WorkspaceSummary[] = [];
    for (const w of all) {
      const org = w.config.crm?.orgId;
      if (org) byOrg.set(org, w);
      else unlinked.push(w);
    }
    return { byOrg, unlinked };
  } catch (e) {
    console.error("[admin] engage", e instanceof Error ? e.message : e);
    return null;
  }
}

const linkedId = async (orgId: string) => (await sb<{ id: string }[]>(`workspaces?config->crm->>orgId=eq.${q(orgId)}&select=id&limit=1`))[0]?.id ?? null;

/** Returns what went wrong in plain words, or null. */
export async function syncCompanyEngage(o: {
  org: { id: string; name: string };
  owner: { name: string; email: string } | null;
  /** The company may use Engage right now. */
  on: boolean;
  modules?: ModuleKey[];
  autoListing?: boolean;
}): Promise<string | null> {
  if (!supabaseConfigured) return o.on ? "Engage isn't connected on this server." : null;
  let id = await linkedId(o.org.id);
  if (!id) {
    if (!o.on) return null;
    if (!o.owner) return "add an owner to this company first, then save again to set up Engage.";
    const email = o.owner.email.trim().toLowerCase();
    const existing = (await sb<UserRow[]>(`app_users?email=eq.${q(email)}&select=username,display_name,role,modules,active,platform_admin,workspace_id&limit=1`))[0];
    id = await workspaceFor({ org: o.org, user: { email, name: o.owner.name, role: "owner", isPlatformAdmin: false } }, existing);
  }
  const ws = await getWorkspace(id);
  if (!ws) return "its Engage workspace could not be found.";
  const modules = o.on && o.modules?.length ? o.modules : undefined;
  const features = o.on && o.autoListing !== undefined ? [...ws.features.filter((f) => f !== AUTO_LISTING), ...(o.autoListing ? [AUTO_LISTING] : [])] : undefined;
  await updateWorkspace(id, {
    // The primary workspace is our own: it's never switched off.
    ...(ws.isPrimary && !o.on ? {} : { status: o.on ? "active" : "suspended", approvedBy: "admin" }),
    ...(modules ? { modules } : {}),
    ...(features ? { features } : {}),
  });
  // The owner gets everything the company has; they decide for their team.
  if (modules) await sb(`app_users?workspace_id=eq.${q(id)}&role=eq.owner`, { method: "PATCH", body: { modules } });
  return null;
}

/** Give an unlinked workspace to a company that has none. */
export async function linkEngage(workspaceId: string, orgId: string): Promise<string | null> {
  const ws = await getWorkspace(workspaceId);
  if (!ws) return "This Engage account isn't there any more.";
  if (ws.config.crm?.orgId) return "This Engage account already belongs to a company.";
  if (await linkedId(orgId)) return "That company already has Engage set up.";
  await updateWorkspace(workspaceId, { config: { crm: { orgId, url: "" } } });
  return null;
}

/** Daily: a company whose time has run out also stops in Engage (no more AI replies). */
export async function pauseEndedCompanies(): Promise<string[]> {
  const live = (await listWorkspaces()).filter((w) => w.status === "active" && !w.isPrimary && w.config.crm?.orgId);
  if (!live.length) return [];
  const O = schema.organizations;
  const orgs = await db.select().from(O).where(inArray(O.id, live.map((w) => w.config.crm!.orgId)));
  const admins = await db.select({ orgId: schema.users.orgId }).from(schema.users).where(eq(schema.users.isPlatformAdmin, true));
  const ended = new Set(orgs.filter((o) => !orgHasAccess(o) && !admins.some((a) => a.orgId === o.id)).map((o) => o.id));
  const paused = live.filter((w) => ended.has(w.config.crm!.orgId));
  for (const w of paused) await updateWorkspace(w.id, { status: "suspended" });
  return paused.map((w) => w.id);
}
