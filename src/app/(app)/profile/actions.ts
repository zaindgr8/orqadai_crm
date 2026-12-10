"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { canSee } from "@/server/team";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";

const text = (max: number, what: string) => z.string().trim().max(max, `${what} is too long`).transform((v) => v || null);
const Input = z.object({
  title: text(80, "Job title"),
  bio: text(600, "The bio"),
  languages: text(120, "Languages"),
  areas: text(160, "Areas"),
  brokerCardNo: text(40, "Broker number"),
  years: z.string().trim().transform((v) => (v ? Number(v) : null)).refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 60), "Enter years of experience as a number"),
});

/** Save an agent profile: your own, or a teammate's if you manage the team. */
export async function saveAgentProfileAction(userId: string, _: { error?: string; ok?: string } | undefined, fd: FormData) {
  const s = await requireUser();
  if (userId !== s.user.id && (!canManage(s.user.role) || !canSee(s, userId))) return { error: "Only managers can change someone else's profile." };
  const p = Input.safeParse(Object.fromEntries(["title", "bio", "languages", "areas", "brokerCardNo", "years"].map((k) => [k, String(fd.get(k) ?? "")])));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Check the form" };
  const { brokerCardNo, ...profile } = p.data;
  const U = schema.users;
  const [found] = await db.update(U).set({ brokerCardNo }).where(and(eq(U.id, userId), eq(U.orgId, s.org.id))).returning({ id: U.id });
  if (!found) return { error: "That person isn't in your team." };
  await db
    .insert(schema.agentProfiles)
    .values({ userId, ...profile })
    .onConflictDoUpdate({ target: schema.agentProfiles.userId, set: { ...profile, updatedAt: new Date() } });
  revalidatePath("/", "layout");
  return { ok: "Saved. Every brochure now uses this profile." };
}
