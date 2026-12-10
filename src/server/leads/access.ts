import "server-only";
import { and, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import { db, schema } from "../db";
import { canManage } from "../auth";
import type { Session } from "../team";

/** Row filter: owners see every lead, heads and managers their team's and any with no agent yet, agents only their own. */
export function leadScope(session: Session): SQL {
  const inOrg = eq(schema.leads.orgId, session.org.id);
  if (!session.team) return inOrg;
  const theirs = inArray(schema.leads.assignedToId, session.team);
  return and(inOrg, canManage(session.user.role) ? or(theirs, isNull(schema.leads.assignedToId)) : theirs)!;
}

/** Load a lead the current user may access, or null. */
export async function getAccessibleLead(session: Session, leadId: string) {
  const [lead] = await db
    .select()
    .from(schema.leads)
    .where(and(leadScope(session), eq(schema.leads.id, leadId)))
    .limit(1);
  return lead ?? null;
}
