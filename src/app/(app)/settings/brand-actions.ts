"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { canSee } from "@/server/team";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { removeBrandImage, saveBrandImage } from "@/server/brand";
import { isDesign, isHex } from "@/lib/brochure-design";

type Result = { ok?: true; error?: string };
export type BrandImageKind = "logo" | "photo";

/** The company logo is for managers; a photo is your own, or a teammate's if you manage the team. */
async function target(kind: BrandImageKind, userId?: string) {
  const s = await requireUser();
  if (kind === "photo") {
    if (!userId || userId === s.user.id) return { orgId: s.org.id, userId: s.user.id };
    if (!canManage(s.user.role) || !canSee(s, userId)) return null;
    const [mate] = await db.select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.id, userId), eq(schema.users.orgId, s.org.id))).limit(1);
    return mate ? { orgId: s.org.id, userId: mate.id } : null;
  }
  if (kind === "logo" && canManage(s.user.role)) return { orgId: s.org.id, userId: null };
  return null;
}

export async function uploadBrandImageAction(kind: BrandImageKind, fd: FormData, userId?: string): Promise<Result> {
  const t = await target(kind, userId);
  if (!t) return { error: "Only managers can change this." };
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose an image." };
  if (file.size > 3_500_000) return { error: "Choose an image under 3.5 MB." };
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return { error: "Use a PNG, JPG or WebP image." };
  try {
    await saveBrandImage(t.orgId, t.userId, Buffer.from(await file.arrayBuffer()));
  } catch {
    return { error: "That image couldn't be saved. Try a different PNG or JPG." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeBrandImageAction(kind: BrandImageKind, userId?: string): Promise<Result> {
  const t = await target(kind, userId);
  if (!t) return { error: "Only managers can change this." };
  await removeBrandImage(t.orgId, t.userId);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveBrandStyleAction(accent: string | null, design: string): Promise<Result> {
  const s = await requireUser();
  if (!canManage(s.user.role)) return { error: "Only managers can change the brand." };
  if ((accent !== null && !isHex(accent)) || !isDesign(design)) return { error: "Pick a colour and a design." };
  await db
    .insert(schema.brandSettings)
    .values({ orgId: s.org.id, accent, design })
    .onConflictDoUpdate({ target: schema.brandSettings.orgId, set: { accent, design } });
  revalidatePath("/settings");
  return { ok: true };
}
