"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { canSee, loadPeople } from "@/server/team";
import { GIVEN_LEVELS, leads, makesLoop } from "@/lib/team";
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
  if (!canSee(session, d.userId)) return;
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

const PlaceForm = z.object({
  level: z.enum(GIVEN_LEVELS),
  department: z.string().trim().max(40).transform((v) => v || null),
  managerId: z.preprocess((v) => v || null, z.uuid().nullable()),
});

/** Set someone's level, department and who they report to. Owners only. */
export async function savePlaceAction(userId: string, _: { error?: string; ok?: string } | undefined, fd: FormData): Promise<{ error?: string; ok?: string }> {
  const session = await requireUser();
  if (session.user.role !== "owner") return { error: "Only the owner can change the team structure." };
  const parsed = PlaceForm.safeParse({ level: fd.get("level"), department: fd.get("department") ?? "", managerId: fd.get("managerId") });
  if (!parsed.success) return { error: "Check the form" };
  const d = parsed.data;
  const { people, ready } = await loadPeople(session.org.id);
  if (!ready) return { error: "The team structure is being switched on. Check back soon." };
  const person = people.find((p) => p.id === userId);
  if (!person || person.level === "owner") return { error: "That person can't be changed." };
  // Picking the owner is the same as reporting straight to the top.
  const boss = people.find((p) => p.id === d.managerId);
  if (d.managerId && (!boss || !leads(boss.level))) return { error: "Pick a head or manager." };
  const managerId = boss && boss.level !== "owner" ? boss.id : null;
  if (managerId && makesLoop(userId, managerId, people)) return { error: `${boss!.name} already works under ${person.name}.` };

  const M = schema.teamMembers;
  await db.transaction(async (tx) => {
    const values = { level: d.level, department: d.department, managerId, updatedAt: new Date() };
    await tx.insert(M).values({ userId, orgId: session.org.id, ...values }).onConflictDoUpdate({ target: M.userId, set: values });
    if (d.level !== person.level) {
      await tx
        .update(schema.users)
        .set({ role: leads(d.level) ? "manager" : "agent", ...(d.level === "support" ? { receivesLeads: false } : {}) })
        .where(and(eq(schema.users.id, userId), eq(schema.users.orgId, session.org.id)));
    }
    // Someone who no longer leads a team hands their people to their own manager.
    if (!leads(d.level)) await tx.update(M).set({ managerId }).where(and(eq(M.orgId, session.org.id), eq(M.managerId, userId)));
  });
  revalidatePath("/", "layout");
  return { ok: "Saved" };
}
