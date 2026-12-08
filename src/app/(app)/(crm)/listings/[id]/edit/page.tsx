import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { ListingForm } from "../../listing-form";

export const metadata: Metadata = { title: "Edit listing" };

export default async function EditListingPage({ params }: PageProps<"/listings/[id]/edit">) {
  const session = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [listing] = await db.select().from(schema.listings).where(and(eq(schema.listings.id, id), eq(schema.listings.orgId, session.org.id))).limit(1);
  if (!listing) notFound();
  if (!canManage(session.user.role) && listing.agentId !== session.user.id) redirect(`/listings/${id}`);
  const [agents, projects] = await Promise.all([
    db.select({ id: schema.users.id, name: schema.users.name }).from(schema.users).where(eq(schema.users.orgId, session.org.id)).orderBy(asc(schema.users.name)),
    db.select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(eq(schema.projects.orgId, session.org.id)).orderBy(asc(schema.projects.name)),
  ]);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/listings/${id}`} className="text-sm text-slate-500 hover:text-ink">← Back to listing</Link>
      <h1 className="mb-6 mt-3 text-2xl font-bold">Edit {listing.ref}</h1>
      <ListingForm listing={listing} agents={agents} projects={projects} canPickAgent={canManage(session.user.role)} />
    </div>
  );
}
