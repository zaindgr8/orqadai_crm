"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { and, asc, eq } from "drizzle-orm";
import { after } from "next/server";
import { appUrl, sendEmail } from "@/server/email/send";
import { workspaceApprovedEmail } from "@/server/email/templates";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { requirePlatformAdmin } from "@/server/auth";
import { LIVE_PRODUCTS, PRODUCTS, type ProductKey } from "@/server/products";

export type AdminFormState = { error?: string; ok?: string } | undefined;

const optionalInt = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : Number(v.replace(/[,\s]/g, ""))))
  .pipe(z.number().int().min(0).nullable());
const optionalDate = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : new Date(`${v}T23:59:59+04:00`)))
  .refine((d) => d === null || !Number.isNaN(d.getTime()), "Enter a valid date");

function slugify(name: string) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return `${base || "company"}-${randomBytes(3).toString("hex")}`;
}

function oneYearFromNow() {
  return new Date(Date.now() + 365 * 86_400_000);
}

/** Approve a company: switch it on, default to one year of access if no end date is set. */
export async function approveOrgAction(orgId: string) {
  await requirePlatformAdmin();
  const [org] = await db.select().from(schema.organizations).where(eq(schema.organizations.id, orgId)).limit(1);
  if (!org) return;
  const accessUntil = org.accessUntil ?? oneYearFromNow();
  await db
    .update(schema.organizations)
    .set({ status: "active", approvedAt: org.approvedAt ?? new Date(), accessUntil })
    .where(eq(schema.organizations.id, orgId));
  // First approval only: tell the owner they're live.
  if (org.status === "pending") {
    const [owner] = await db
      .select({ name: schema.users.name, email: schema.users.email })
      .from(schema.users)
      .where(and(eq(schema.users.orgId, orgId), eq(schema.users.role, "owner"), eq(schema.users.isActive, true)))
      .orderBy(asc(schema.users.createdAt))
      .limit(1);
    if (owner) {
      const url = await appUrl();
      after(() => sendEmail({ to: owner.email, ...workspaceApprovedEmail({ ...owner, company: org.name, seats: org.seats, accessUntil, url }) }));
    }
  }
  revalidatePath("/admin");
  revalidatePath(`/admin/${orgId}`);
}

export async function suspendOrgAction(orgId: string) {
  const session = await requirePlatformAdmin();
  if (orgId === session.org.id) return; // never lock yourself out
  await db.update(schema.organizations).set({ status: "suspended" }).where(eq(schema.organizations.id, orgId));
  revalidatePath("/admin");
  revalidatePath(`/admin/${orgId}`);
}

const PlanForm = z.object({
  name: z.string().trim().min(2, "Enter the company name").max(120),
  seats: z.coerce.number().int().min(1, "At least 1 seat").max(5000),
  accessUntil: optionalDate,
  annualPrice: optionalInt,
  adminNote: z.string().trim().max(2000).transform((v) => v || null),
});

export async function updateOrgPlanAction(orgId: string, _: AdminFormState, formData: FormData): Promise<AdminFormState> {
  await requirePlatformAdmin();
  const parsed = PlanForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form" };
  await db.update(schema.organizations).set(parsed.data).where(eq(schema.organizations.id, orgId));
  revalidatePath("/admin");
  revalidatePath(`/admin/${orgId}`);
  return { ok: "Saved." };
}

const NewCompanyForm = z.object({
  company: z.string().trim().min(2, "Enter the company name").max(120),
  ownerName: z.string().trim().min(2, "Enter the owner's name").max(120),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  password: z.string().min(8, "Temporary password must be at least 8 characters").max(200),
  seats: z.coerce.number().int().min(1).max(5000),
  accessUntil: optionalDate,
  annualPrice: optionalInt,
  adminNote: z.string().trim().max(2000).transform((v) => v || null),
});

/** Create an active company and its owner login in one go (client already paid). */
export async function createCompanyAction(_: AdminFormState, formData: FormData): Promise<AdminFormState> {
  await requirePlatformAdmin();
  const parsed = NewCompanyForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form" };
  const d = parsed.data;

  const [taken] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, d.email)).limit(1);
  if (taken) return { error: "This email already has a Orqad AI CRM account." };

  const passwordHash = await bcrypt.hash(d.password, 12);
  const orgId = await db.transaction(async (tx) => {
    const [org] = await tx
      .insert(schema.organizations)
      .values({
        name: d.company,
        slug: slugify(d.company),
        apiKey: `pm_live_${randomBytes(24).toString("hex")}`,
        status: "active",
        approvedAt: new Date(),
        seats: d.seats,
        accessUntil: d.accessUntil ?? oneYearFromNow(),
        annualPrice: d.annualPrice,
        adminNote: d.adminNote,
      })
      .returning({ id: schema.organizations.id });
    await tx.insert(schema.users).values({
      orgId: org.id,
      name: d.ownerName,
      email: d.email,
      passwordHash,
      role: "owner",
      receivesLeads: true,
    });
    return org.id;
  });
  revalidatePath("/admin");
  redirect(`/admin/${orgId}?created=1`);
}

const AddUserForm = z.object({
  name: z.string().trim().min(2, "Enter a name").max(120),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  role: z.enum(schema.roleEnum.enumValues),
  password: z.string().min(8, "Temporary password must be at least 8 characters").max(200),
});

/** Give an email access to a company (admin can go over the seat count if needed). */
export async function adminAddUserAction(orgId: string, _: AdminFormState, formData: FormData): Promise<AdminFormState> {
  await requirePlatformAdmin();
  const parsed = AddUserForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form" };
  const [taken] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, parsed.data.email)).limit(1);
  if (taken) return { error: "This email already has a Orqad AI CRM account." };
  await db.insert(schema.users).values({
    orgId,
    name: parsed.data.name,
    email: parsed.data.email,
    role: parsed.data.role,
    passwordHash: await bcrypt.hash(parsed.data.password, 12),
  });
  revalidatePath(`/admin/${orgId}`);
  return { ok: `${parsed.data.email} can now sign in with the temporary password.` };
}

export async function toggleUserActiveAction(orgId: string, userId: string) {
  const session = await requirePlatformAdmin();
  if (userId === session.user.id) return;
  const [u] = await db
    .select({ isActive: schema.users.isActive })
    .from(schema.users)
    .where(and(eq(schema.users.id, userId), eq(schema.users.orgId, orgId)))
    .limit(1);
  if (!u) return;
  await db.update(schema.users).set({ isActive: !u.isActive }).where(eq(schema.users.id, userId));
  revalidatePath(`/admin/${orgId}`);
}

const ResetForm = z.object({ password: z.string().min(8, "At least 8 characters").max(200) });

export async function resetPasswordAction(orgId: string, userId: string, _: AdminFormState, formData: FormData): Promise<AdminFormState> {
  await requirePlatformAdmin();
  const parsed = ResetForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  await db
    .update(schema.users)
    .set({ passwordHash: await bcrypt.hash(parsed.data.password, 12) })
    .where(and(eq(schema.users.id, userId), eq(schema.users.orgId, orgId)));
  return { ok: "Password changed." };
}

/** Switch one Orqad AI product (CRM, Engage) on or off for a company. */
export async function setOrgProductAction(orgId: string, product: string, on: boolean) {
  await requirePlatformAdmin();
  if (!LIVE_PRODUCTS.includes(product as ProductKey)) return;
  const [org] = await db.select({ products: schema.organizations.products }).from(schema.organizations).where(eq(schema.organizations.id, orgId)).limit(1);
  if (!org) return;
  // All products, so one that is hidden for now keeps its setting.
  const next = (Object.keys(PRODUCTS) as ProductKey[]).filter((p) => (p === product ? on : org.products.includes(p)));
  await db.update(schema.organizations).set({ products: next }).where(eq(schema.organizations.id, orgId));
  revalidatePath("/admin");
  revalidatePath(`/admin/${orgId}`);
}

/** The most a company may spend on SEO data (DataForSEO) each month, in US dollars. */
export async function setSeoLimitAction(orgId: string, _: { error?: string; ok?: string } | undefined, fd: FormData) {
  await requirePlatformAdmin();
  const n = Number(fd.get("limit"));
  if (!Number.isInteger(n) || n < 0 || n > 10_000) return { error: "Enter whole dollars, 0 to 10,000." };
  await db.update(schema.organizations).set({ seoMonthlyLimitUsd: n }).where(eq(schema.organizations.id, orgId));
  revalidatePath(`/admin/${orgId}`);
  return { ok: "Saved." };
}
