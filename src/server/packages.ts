import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "./db";

/** Before migration 0020 has run there are no packages. */
async function orNone<T>(q: PromiseLike<T[]>): Promise<T[] | null> {
  try {
    return await q;
  } catch (e) {
    if ((e as { cause?: { code?: string } }).cause?.code === "42P01") return null;
    throw e;
  }
}

/** Every package, or null until migration 0020 has run. */
export const listPackages = () => orNone(db.select().from(schema.packages).orderBy(asc(schema.packages.createdAt), asc(schema.packages.name)));

/** Package names by company. */
export async function companyPackages(): Promise<Map<string, string>> {
  const P = schema.orgPlans;
  const rows = await orNone(db.select({ orgId: P.orgId, name: schema.packages.name }).from(P).innerJoin(schema.packages, eq(schema.packages.id, P.packageId)));
  return new Map((rows ?? []).map((r) => [r.orgId, r.name]));
}

export async function companyPlan(orgId: string) {
  return (await orNone(db.select().from(schema.orgPlans).where(eq(schema.orgPlans.orgId, orgId)).limit(1)))?.[0] ?? null;
}
