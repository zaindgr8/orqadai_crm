"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";

export type InventoryFormState = { error?: string } | undefined;

const text = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();
const int = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : Number(v.replace(/[,\s]/g, ""))))
  .pipe(z.number().int().min(0).nullable())
  .optional();
const uuidOrNull = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(z.uuid().nullable())
  .optional();

const ListingForm = z.object({
  title: z.string().trim().min(3, "Give the listing a short title").max(160),
  purpose: z.enum(schema.listingPurposeEnum.enumValues),
  status: z.enum(schema.listingStatusEnum.enumValues),
  propertyType: text,
  area: text,
  building: text,
  bedrooms: int,
  bathrooms: int,
  sizeSqft: int,
  price: int,
  permitNumber: text,
  description: text,
  agentId: uuidOrNull,
  projectId: uuidOrNull,
});

/** Make sure linked agent/project belong to this company. */
async function checkLinks(orgId: string, agentId?: string | null, projectId?: string | null) {
  if (agentId) {
    const [a] = await db.select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.id, agentId), eq(schema.users.orgId, orgId))).limit(1);
    if (!a) return false;
  }
  if (projectId) {
    const [p] = await db.select({ id: schema.projects.id }).from(schema.projects).where(and(eq(schema.projects.id, projectId), eq(schema.projects.orgId, orgId))).limit(1);
    if (!p) return false;
  }
  return true;
}

export async function saveListingAction(listingId: string | null, _: InventoryFormState, formData: FormData): Promise<InventoryFormState> {
  const session = await requireUser();
  const parsed = ListingForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form" };
  const d = parsed.data;
  const agentId = canManage(session.user.role) ? (d.agentId ?? null) : session.user.id;
  if (!(await checkLinks(session.org.id, agentId, d.projectId))) return { error: "Pick an agent and project from your company." };

  const values = { ...d, agentId, projectId: d.projectId ?? null, updatedAt: new Date() };
  let id = listingId;
  if (listingId) {
    const [existing] = await db.select().from(schema.listings).where(and(eq(schema.listings.id, listingId), eq(schema.listings.orgId, session.org.id))).limit(1);
    if (!existing) return { error: "Listing not found." };
    if (!canManage(session.user.role) && existing.agentId !== session.user.id) return { error: "Only the listing agent or a manager can edit this listing." };
    await db.update(schema.listings).set(values).where(eq(schema.listings.id, listingId));
  } else {
    const [{ n }] = await db.select({ n: count() }).from(schema.listings).where(eq(schema.listings.orgId, session.org.id));
    let ref = `PM-${1001 + n}`;
    const [clash] = await db.select({ id: schema.listings.id }).from(schema.listings).where(and(eq(schema.listings.orgId, session.org.id), eq(schema.listings.ref, ref))).limit(1);
    if (clash) ref = `PM-${1001 + n}-${Math.floor(Math.random() * 90 + 10)}`;
    const [row] = await db.insert(schema.listings).values({ ...values, orgId: session.org.id, ref }).returning({ id: schema.listings.id });
    id = row.id;
  }
  revalidatePath("/listings");
  redirect(`/listings/${id}`);
}

export async function setListingStatusAction(listingId: string, formData: FormData) {
  const session = await requireUser();
  const status = z.enum(schema.listingStatusEnum.enumValues).parse(formData.get("status"));
  const [l] = await db.select().from(schema.listings).where(and(eq(schema.listings.id, listingId), eq(schema.listings.orgId, session.org.id))).limit(1);
  if (!l || (!canManage(session.user.role) && l.agentId !== session.user.id)) return;
  await db.update(schema.listings).set({ status, updatedAt: new Date() }).where(eq(schema.listings.id, listingId));
  revalidatePath("/listings");
  revalidatePath(`/listings/${listingId}`);
}

const ProjectForm = z.object({
  name: z.string().trim().min(2, "Enter the project name").max(160),
  developer: text,
  area: text,
  status: z.enum(schema.projectStatusEnum.enumValues),
  handover: text,
  paymentPlan: text,
  startingPrice: int,
  description: text,
});

export async function saveProjectAction(projectId: string | null, _: InventoryFormState, formData: FormData): Promise<InventoryFormState> {
  const session = await requireUser();
  if (!canManage(session.user.role)) return { error: "Only owners and managers can edit projects." };
  const parsed = ProjectForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form" };
  let id = projectId;
  if (projectId) {
    await db.update(schema.projects).set(parsed.data).where(and(eq(schema.projects.id, projectId), eq(schema.projects.orgId, session.org.id)));
  } else {
    const [row] = await db.insert(schema.projects).values({ ...parsed.data, orgId: session.org.id }).returning({ id: schema.projects.id });
    id = row.id;
  }
  revalidatePath("/projects");
  redirect(`/projects/${id}`);
}

const UnitForm = z.object({
  unitNo: z.string().trim().min(1, "Enter the unit number").max(40),
  unitType: text,
  bedrooms: int,
  sizeSqft: int,
  price: int,
});

export async function addUnitAction(projectId: string, _: InventoryFormState, formData: FormData): Promise<InventoryFormState> {
  const session = await requireUser();
  if (!canManage(session.user.role)) return { error: "Only owners and managers can add units." };
  const parsed = UnitForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form" };
  const [p] = await db.select({ id: schema.projects.id }).from(schema.projects).where(and(eq(schema.projects.id, projectId), eq(schema.projects.orgId, session.org.id))).limit(1);
  if (!p) return { error: "Project not found." };
  await db.insert(schema.units).values({ ...parsed.data, orgId: session.org.id, projectId });
  revalidatePath(`/projects/${projectId}`);
  return undefined;
}

/** Agents can reserve or release units; anyone in the company can update availability. */
export async function setUnitStatusAction(unitId: string, formData: FormData) {
  const session = await requireUser();
  const status = z.enum(schema.unitStatusEnum.enumValues).parse(formData.get("status"));
  const [u] = await db
    .update(schema.units)
    .set({ status })
    .where(and(eq(schema.units.id, unitId), eq(schema.units.orgId, session.org.id)))
    .returning({ projectId: schema.units.projectId });
  if (u) revalidatePath(`/projects/${u.projectId}`);
}
