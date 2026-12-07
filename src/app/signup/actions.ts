"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { createSession } from "@/server/auth";
import { normalizePhone } from "@/lib/phone";
import { formatPhone } from "@/lib/labels";

const SignupForm = z.object({
  company: z.string().trim().min(2, "Enter your company name").max(120),
  name: z.string().trim().min(2, "Enter your name").max(120),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  phone: z.string().trim().min(1, "Enter your mobile number so we can confirm your plan").max(40),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

function slugify(name: string) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "company"}-${randomBytes(3).toString("hex")}`;
}

/** Create a new company workspace and its owner account, then sign in. */
export async function signupAction(_: { error?: string } | undefined, formData: FormData) {
  const parsed = SignupForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form" };
  const { company, name, email, password } = parsed.data;
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) return { error: "Enter a valid mobile number, e.g. 050 123 4567 or +44 7700 900123" };

  const [taken] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);
  if (taken) return { error: "An account with this email already exists. Sign in instead." };

  const passwordHash = await bcrypt.hash(password, 12);
  const { user, org } = await db.transaction(async (tx) => {
    const [org] = await tx
      .insert(schema.organizations)
      .values({
        name: company,
        slug: slugify(company),
        apiKey: `pm_live_${randomBytes(24).toString("hex")}`,
      })
      .returning();
    const [user] = await tx
      .insert(schema.users)
      .values({
        orgId: org.id,
        name,
        email,
        phone,
        passwordHash,
        role: "owner",
        receivesLeads: true,
      })
      .returning();
    // Let Devmate admins know a company is waiting (shown in their notifications bell).
    const admins = await tx
      .select({ id: schema.users.id, orgId: schema.users.orgId })
      .from(schema.users)
      .where(and(eq(schema.users.isPlatformAdmin, true), eq(schema.users.isActive, true)));
    if (admins.length)
      await tx.insert(schema.notifications).values(
        admins.map((a) => ({
          orgId: a.orgId,
          userId: a.id,
          type: "system" as const,
          title: `New sign-up waiting for approval: ${company}`,
          body: `${name} · ${formatPhone(phone)} · ${email}`,
        })),
      );
    return { user, org };
  });

  await createSession(user.id, org.id);
  // New companies wait for Devmate to approve them (payment is arranged directly).
  redirect("/pending");
}
