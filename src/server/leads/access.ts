import "server-only";
import { and, eq, type SQL } from "drizzle-orm";
import { db, schema } from "../db";
import { canManage } from "../auth";

type Session = { user: schema.User; org: schema.Organization };

/** Row filter: managers see every lead in the org, agents only their own. */
export function leadScope(session: Session): SQL {
  const inOrg = eq(schema.leads.orgId, session.org.id);
  return canManage(session.user.role)
    ? inOrg
    : and(inOrg, eq(schema.leads.assignedToId, session.user.id))!;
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
