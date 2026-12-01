"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { createSession } from "@/server/auth";

const SignupForm = z.object({
  company: z.string().trim().min(2, "Enter your company name").max(120),
  name: z.string().trim().min(2, "Enter your name").max(120),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  phone: z.string().trim().max(40).optional(),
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
  const { company, name, email, phone, password } = parsed.data;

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
        phone: phone || null,
        passwordHash,
        role: "owner",
        receivesLeads: true,
      })
      .returning();
    return { user, org };
  });

  await createSession(user.id, org.id);
  // New companies wait for Devmate to approve them (payment is arranged directly).
  redirect("/pending");
}
