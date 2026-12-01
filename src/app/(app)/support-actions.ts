"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { requirePlatformAdmin, requireUser } from "@/server/auth";
import { INTEGRATIONS, integrationName } from "@/lib/integrations";

export type SupportFormState = { ok?: boolean; error?: string } | undefined;

const Form = z.object({
  feature: z.string().trim().min(1).max(60),
  message: z
    .string()
    .trim()
    .max(2000)
    .transform((v) => v || null)
    .optional(),
});

/** A company asks Devmate to switch on a feature (or sends a general support message). */
export async function requestSupportAction(_: SupportFormState, formData: FormData): Promise<SupportFormState> {
  const session = await requireUser();
  const parsed = Form.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Write a short message so our team knows what you need." };
  const { feature, message } = parsed.data;
  if (feature !== "support" && !INTEGRATIONS.some((i) => i.key === feature)) return { error: "Unknown feature." };
  if (feature === "support" && !message) return { error: "Write a short message so our team knows what you need." };

  const [open] = await db
    .select({ id: schema.supportRequests.id })
    .from(schema.supportRequests)
    .where(and(eq(schema.supportRequests.orgId, session.org.id), eq(schema.supportRequests.feature, feature), eq(schema.supportRequests.status, "open")))
    .limit(1);
  if (open && feature !== "support") return { ok: true };

  await db.insert(schema.supportRequests).values({ orgId: session.org.id, userId: session.user.id, feature, message: message ?? null });

  // Tell every Devmate admin in their own workspace.
  const admins = await db.select({ id: schema.users.id, orgId: schema.users.orgId }).from(schema.users).where(and(eq(schema.users.isPlatformAdmin, true), eq(schema.users.isActive, true)));
  if (admins.length) {
    await db.insert(schema.notifications).values(
      admins.map((a) => ({
        orgId: a.orgId,
        userId: a.id,
        type: "system" as const,
        title: `${session.org.name}: ${feature === "support" ? "support request" : `wants ${integrationName(feature)}`}`,
        body: `${session.user.name} · ${session.user.email}${message ? ` · ${message.slice(0, 140)}` : ""}`,
      })),
    );
  }
  revalidatePath("/integrations");
  revalidatePath("/admin");
  return { ok: true };
}

export async function resolveSupportRequestAction(id: string) {
  await requirePlatformAdmin();
  await db.update(schema.supportRequests).set({ status: "done", resolvedAt: new Date() }).where(eq(schema.supportRequests.id, id));
  revalidatePath("/admin");
}
