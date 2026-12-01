import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { ListingForm } from "../listing-form";

export const metadata: Metadata = { title: "Add listing" };

export default async function NewListingPage() {
  const session = await requireUser();
  const [agents, projects] = await Promise.all([
    db.select({ id: schema.users.id, name: schema.users.name }).from(schema.users).where(eq(schema.users.orgId, session.org.id)).orderBy(asc(schema.users.name)),
    db.select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(eq(schema.projects.orgId, session.org.id)).orderBy(asc(schema.projects.name)),
  ]);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/listings" className="text-sm text-slate-500 hover:text-ink">← All listings</Link>
      <h1 className="mb-6 mt-3 text-2xl font-bold">Add listing</h1>
      <ListingForm listing={null} agents={agents} projects={projects} canPickAgent={canManage(session.user.role)} />
    </div>
  );
}
