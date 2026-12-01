"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";

const DUBAI = 4 * 3_600_000;
const dubaiToday = async () => new Date(Date.now() + DUBAI).toISOString().slice(0, 10);

const Coords = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).nullable();

/** Start my working day. Location is optional and only saved if the agent allows it. */
export async function checkInAction(coords: { lat: number; lng: number } | null) {
  const session = await requireUser();
  const c = Coords.safeParse(coords).data ?? null;
  const day = await dubaiToday();
  await db
    .insert(schema.attendance)
    .values({ orgId: session.org.id, userId: session.user.id, workDate: day, lat: c?.lat ?? null, lng: c?.lng ?? null })
    .onConflictDoNothing();
  revalidatePath("/", "layout");
}

export async function checkOutAction() {
  const session = await requireUser();
  const day = await dubaiToday();
  await db
    .update(schema.attendance)
    .set({ checkOutAt: new Date() })
    .where(and(eq(schema.attendance.userId, session.user.id), eq(schema.attendance.workDate, day)));
  revalidatePath("/", "layout");
}

const TargetForm = z.object({
  userId: z.uuid(),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  calls: z.coerce.number().int().min(0).max(100000),
  siteVisits: z.coerce.number().int().min(0).max(100000),
  deals: z.coerce.number().int().min(0).max(100000),
});

export async function saveTargetAction(formData: FormData) {
  const session = await requireUser();
  if (!canManage(session.user.role)) return;
  const parsed = TargetForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const d = parsed.data;
  const [member] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.id, d.userId), eq(schema.users.orgId, session.org.id)))
    .limit(1);
  if (!member) return;
  await db
    .insert(schema.targets)
    .values({ orgId: session.org.id, ...d })
    .onConflictDoUpdate({ target: [schema.targets.userId, schema.targets.month], set: { calls: d.calls, siteVisits: d.siteVisits, deals: d.deals } });
  revalidatePath("/team");
}
