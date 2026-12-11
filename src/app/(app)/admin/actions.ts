"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { and, asc, eq } from "drizzle-orm";
import { after } from "next/server";
import { appUrl, sendEmail } from "@/server/email/send";
import { workspaceApprovedEmail, workspaceRejectedEmail } from "@/server/email/templates";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { orgHasAccess, requirePlatformAdmin } from "@/server/auth";
import { LIVE_PRODUCTS, orgHasProduct } from "@/server/products";
import { listPackages } from "@/server/packages";
import { parseAccess } from "@/server/admin-access";
import { ADMIN_WORKSPACE_COOKIE } from "@/engage/lib/auth/current";
import type { ModuleKey } from "@/engage/lib/auth/modules";
import { linkEngage, syncCompanyEngage } from "@/engage/lib/tenant/companies";
import { getWorkspace } from "@/engage/lib/tenant/workspaces";

export type AdminFormState = { error?: string; ok?: string } | undefined;

function slugify(name: string) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return `${base || "company"}-${randomBytes(3).toString("hex")}`;
}

const done = (orgId: string) => {
  revalidatePath("/admin", "layout");
  revalidatePath(`/admin/${orgId}`);
};

async function ownerOf(orgId: string) {
  const [owner] = await db
    .select({ name: schema.users.name, email: schema.users.email })
    .from(schema.users)
    .where(and(eq(schema.users.orgId, orgId), eq(schema.users.role, "owner"), eq(schema.users.isActive, true)))
    .orderBy(asc(schema.users.createdAt))
    .limit(1);
  return owner ?? null;
}

/** Makes Engage match what the company may use. Returns what went wrong, if anything. */
async function matchEngage(orgId: string, parts?: { modules: ModuleKey[]; autoListing: boolean }): Promise<string | null> {
  const [org] = await db.select().from(schema.organizations).where(eq(schema.organizations.id, orgId)).limit(1);
  if (!org) return null;
  try {
    return await syncCompanyEngage({ org, owner: await ownerOf(orgId), on: orgHasAccess(org) && orgHasProduct(org, "engage"), ...parts });
  } catch (e) {
    console.error("[admin] engage", e);
    return "Engage couldn't be reached. Save again in a minute.";
  }
}

/** Switch a suspended company back on. */
export async function approveOrgAction(orgId: string) {
  await requirePlatformAdmin();
  await db
    .update(schema.organizations)
    .set({ status: "active" })
    .where(and(eq(schema.organizations.id, orgId), eq(schema.organizations.status, "suspended")));
  await matchEngage(orgId);
  done(orgId);
}

export async function suspendOrgAction(orgId: string) {
  const session = await requirePlatformAdmin();
  if (orgId === session.org.id) return; // never lock yourself out
  await db
    .update(schema.organizations)
    .set({ status: "suspended" })
    .where(and(eq(schema.organizations.id, orgId), eq(schema.organizations.status, "active")));
  await matchEngage(orgId);
  done(orgId);
}

/** Turn down a sign-up. It can still be approved later. */
export async function rejectOrgAction(orgId: string, _: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const session = await requirePlatformAdmin();
  if (orgId === session.org.id) return { error: "You can't reject your own company." };
  const reason = String(fd.get("reason") ?? "").trim().slice(0, 500) || null;
  if (!(await listPackages())) return { error: "Rejecting needs the database update first." };
  // Only while it's still waiting, so an approval in another tab wins.
  const [org] = await db
    .update(schema.organizations)
    .set({ status: "rejected" })
    .where(and(eq(schema.organizations.id, orgId), eq(schema.organizations.status, "pending")))
    .returning({ name: schema.organizations.name });
  if (!org) return { error: "This company isn't waiting for approval any more. Refresh the page." };
  await db
    .insert(schema.orgPlans)
    .values({ orgId, rejectReason: reason })
    .onConflictDoUpdate({ target: schema.orgPlans.orgId, set: { rejectReason: reason, updatedAt: new Date() } });
  const owner = await ownerOf(orgId);
  if (owner && fd.get("email") === "on") after(() => sendEmail({ to: owner.email, ...workspaceRejectedEmail({ name: owner.name, company: org.name, reason }) }));
  done(orgId);
  return { ok: "Rejected." };
}

/** What a company may use: products, seats and time. With intent=approve it's also switched on. */
export async function saveAccessAction(orgId: string, _: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const session = await requirePlatformAdmin();
  const parsed = parseAccess(fd);
  if ("error" in parsed) return parsed;
  const { name, packageId, products, modules, autoListing, ...plan } = parsed.data;
  if (!name) return { error: "Enter the company name" };
  const [org] = await db.select().from(schema.organizations).where(eq(schema.organizations.id, orgId)).limit(1);
  if (!org) return { error: "This company isn't there any more." };
  const approve = fd.get("intent") === "approve" && (org.status === "pending" || org.status === "rejected");
  if (approve && plan.accessUntil && plan.accessUntil <= new Date()) return { error: "The end date has already passed." };
  if (orgId === session.org.id && !products.includes("crm")) return { error: "Keep CRM on for your own company." };

  // Products hidden for now keep their setting.
  const hidden = org.products.filter((k) => !(LIVE_PRODUCTS as string[]).includes(k));
  await db
    .update(schema.organizations)
    .set({ name, ...plan, products: [...products, ...hidden], ...(approve ? { status: "active" as const, approvedAt: org.approvedAt ?? new Date() } : {}) })
    .where(eq(schema.organizations.id, orgId));
  await savePackage(orgId, packageId, approve);

  if (approve) {
    const owner = await ownerOf(orgId);
    if (owner) {
      const url = await appUrl();
      after(() => sendEmail({ to: owner.email, ...workspaceApprovedEmail({ ...owner, company: name, seats: plan.seats, accessUntil: plan.accessUntil, url }) }));
    }
  }
  const problem = await matchEngage(orgId, fd.has("keepParts") ? undefined : { modules, autoListing });
  done(orgId);
  if (problem) return { error: `Saved, but: ${problem}` };
  return { ok: approve ? `${name} is approved and switched on.` : "Saved." };
}

/** Remember which package a company is on. */
async function savePackage(orgId: string, packageId: string | null, clearReason = false) {
  const all = await listPackages();
  if (!all) return; // migration 0020 hasn't run yet
  const id = all.some((x) => x.id === packageId) ? packageId : null;
  await db
    .insert(schema.orgPlans)
    .values({ orgId, packageId: id })
    .onConflictDoUpdate({ target: schema.orgPlans.orgId, set: { packageId: id, updatedAt: new Date(), ...(clearReason ? { rejectReason: null } : {}) } });
}

/** Add or change a package. Companies already on it keep what they have. */
export async function savePackageAction(id: string | null, _: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requirePlatformAdmin();
  const parsed = parseAccess(fd);
  if ("error" in parsed) return parsed;
  const months = String(fd.get("months") ?? "").trim();
  const m = months === "" ? null : Number(months);
  if (m !== null && (!Number.isInteger(m) || m < 1 || m > 120)) return { error: "Months must be 1 to 120, or empty for no end date." };
  const d = parsed.data;
  if (!d.name) return { error: "Name the package" };
  const row = { name: d.name, products: d.products as string[], engageModules: d.modules as string[], autoListing: d.autoListing, seats: d.seats, months: m, annualPrice: d.annualPrice };
  if (id) await db.update(schema.packages).set(row).where(eq(schema.packages.id, id));
  else await db.insert(schema.packages).values(row);
  revalidatePath("/admin", "layout");
  return { ok: "Saved." };
}

export async function deletePackageAction(id: string) {
  await requirePlatformAdmin();
  await db.delete(schema.packages).where(eq(schema.packages.id, id));
  revalidatePath("/admin", "layout");
}

/** Work inside a company's Engage, as its owner. */
export async function openEngageAction(workspaceId: string) {
  await requirePlatformAdmin();
  if (!(await getWorkspace(workspaceId))) return;
  (await cookies()).set(ADMIN_WORKSPACE_COOKIE, workspaceId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 8 });
  redirect("/engage");
}

/** Give an Engage account from before the CRM to a company. */
export async function linkEngageAction(workspaceId: string, _: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requirePlatformAdmin();
  const orgId = String(fd.get("orgId") ?? "");
  const [org] = z.uuid().safeParse(orgId).success ? await db.select({ id: schema.organizations.id }).from(schema.organizations).where(eq(schema.organizations.id, orgId)).limit(1) : [];
  if (!org) return { error: "Pick a company." };
  const error = await linkEngage(workspaceId, org.id);
  if (error) return { error };
  done(org.id);
  return { ok: "Linked." };
}

const NewCompanyForm = z.object({
  company: z.string().trim().min(2, "Enter the company name").max(120),
  ownerName: z.string().trim().min(2, "Enter the owner's name").max(120),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  password: z.string().min(8, "Temporary password must be at least 8 characters").max(200),
});

/** Create an active company and its owner login in one go (client already paid). */
export async function createCompanyAction(_: AdminFormState, formData: FormData): Promise<AdminFormState> {
  await requirePlatformAdmin();
  const parsed = NewCompanyForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form" };
  const access = parseAccess(formData);
  if ("error" in access) return access;
  const d = parsed.data;
  const { packageId, products, modules, autoListing, seats, accessUntil, annualPrice, adminNote } = access.data;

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
        products,
        seats,
        accessUntil,
        annualPrice,
        adminNote,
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
  await savePackage(orgId, packageId);
  const problem = await matchEngage(orgId, { modules, autoListing });
  revalidatePath("/admin");
  redirect(`/admin/${orgId}?created=${problem ? "engage" : "1"}`);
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

/** The most a company may spend on SEO data (DataForSEO) each month, in US dollars. */
export async function setSeoLimitAction(orgId: string, _: { error?: string; ok?: string } | undefined, fd: FormData) {
  await requirePlatformAdmin();
  const n = Number(fd.get("limit"));
  if (!Number.isInteger(n) || n < 0 || n > 10_000) return { error: "Enter whole dollars, 0 to 10,000." };
  await db.update(schema.organizations).set({ seoMonthlyLimitUsd: n }).where(eq(schema.organizations.id, orgId));
  revalidatePath(`/admin/${orgId}`);
  return { ok: "Saved." };
}
