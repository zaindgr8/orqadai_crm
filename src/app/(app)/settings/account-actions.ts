"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth";
import { normalizePhone } from "@/lib/phone";

export type AccountState = { error?: string; ok?: string } | undefined;

const Profile = z.object({
  name: z.string().trim().min(2, "Enter your name").max(120),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  phone: z.string().trim().max(40),
});

/** Change your own name, email and mobile. A new email needs your current password. */
export async function updateProfileAction(_: AccountState, fd: FormData): Promise<AccountState> {
  const { user } = await requireUser();
  const parsed = Profile.safeParse({ name: fd.get("name"), email: fd.get("email"), phone: fd.get("phone") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form" };
  const { name, email } = parsed.data;
  const phone = parsed.data.phone ? normalizePhone(parsed.data.phone) : null;
  if (parsed.data.phone && !phone) return { error: "Enter a valid mobile number, e.g. 050 123 4567" };

  if (email !== user.email) {
    const current = String(fd.get("currentPassword") ?? "");
    if (!current) return { error: "Enter your current password to change your email." };
    if (!(await bcrypt.compare(current, user.passwordHash))) return { error: "Your current password isn't right." };
    const [taken] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(and(eq(schema.users.email, email), ne(schema.users.id, user.id)))
      .limit(1);
    if (taken) return { error: "Another account already uses this email." };
  }

  await db.update(schema.users).set({ name, email, phone }).where(eq(schema.users.id, user.id));
  revalidatePath("/", "layout");
  return { ok: email !== user.email ? `Saved. Sign in with ${email} from now on.` : "Saved." };
}

/** Change your own password. */
export async function changePasswordAction(_: AccountState, fd: FormData): Promise<AccountState> {
  const { user } = await requireUser();
  const current = String(fd.get("currentPassword") ?? "");
  const next = String(fd.get("newPassword") ?? "");
  const confirm = String(fd.get("confirmPassword") ?? "");
  if (!(await bcrypt.compare(current, user.passwordHash))) return { error: "Your current password isn't right." };
  if (next.length < 8 || next.length > 200) return { error: "Use at least 8 characters for the new password." };
  if (next !== confirm) return { error: "The two new passwords don't match." };
  if (next === current) return { error: "Choose a password different from the current one." };
  await db.update(schema.users).set({ passwordHash: await bcrypt.hash(next, 12) }).where(eq(schema.users.id, user.id));
  return { ok: "Password changed. Use the new one next time you sign in." };
}
