import "server-only";
import { and, eq, type SQL } from "drizzle-orm";
import { db, schema } from "./db";
import { inTeam, type Session } from "./team";

/** Owners see every deal, heads and managers their team's, agents only their own. */
export function dealScope(session: Session): SQL {
  return and(eq(schema.deals.orgId, session.org.id), inTeam(session, schema.deals.agentId))!;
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
