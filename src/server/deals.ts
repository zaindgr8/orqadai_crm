import "server-only";
import { and, eq, type SQL } from "drizzle-orm";
import { db, schema } from "./db";
import { canManage } from "./auth";

type Session = { user: schema.User; org: schema.Organization };

/** Managers see every deal in the company, agents only their own. */
export function dealScope(session: Session): SQL {
  const inOrg = eq(schema.deals.orgId, session.org.id);
  return canManage(session.user.role) ? inOrg : and(inOrg, eq(schema.deals.agentId, session.user.id))!;
}

export async function getAccessibleDeal(session: Session, id: string) {
  const [deal] = await db.select().from(schema.deals).where(and(dealScope(session), eq(schema.deals.id, id))).limit(1);
  return deal ?? null;
}

/** Commission left after the co-broker's cut, split between agent and company. */
export function splitCommission(d: Pick<schema.Deal, "commission" | "agentSharePct" | "coBrokerSharePct">) {
  const coBroker = Math.round((d.commission * d.coBrokerSharePct) / 100);
  const net = d.commission - coBroker;
  const agent = Math.round((net * d.agentSharePct) / 100);
  return { coBroker, agent, company: net - agent };
}
