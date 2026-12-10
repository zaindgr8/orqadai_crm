"use server";

import { z } from "zod";
import { requireUser } from "@/server/auth";
import { readPaste } from "@/server/ai/paste";
import { writeInsight, type InsightInput } from "@/server/ai/insight";
import { PASTE_KINDS, type PasteKind } from "@/lib/ai-paste";

const Insight = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("lead"), id: z.uuid() }),
  z.object({ kind: z.literal("day") }),
  z.object({ kind: z.literal("report"), from: z.string().max(10), to: z.string().max(10), agent: z.uuid().optional(), source: z.string().max(40).optional() }),
  z.object({ kind: z.literal("team"), id: z.uuid(), days: z.number().int().min(1).max(90), self: z.boolean() }),
]);

type Result = { text?: string; error?: string };

export async function aiInsightAction(input: InsightInput): Promise<Result> {
  const s = await requireUser();
  const p = Insight.safeParse(input);
  if (!p.success) return { error: "Couldn't read this page. Refresh and try again." };
  try {
    return await writeInsight(s, p.data);
  } catch (e) {
    console.error("ai insight failed", e instanceof Error ? e.message : e);
    return { error: "Couldn't do that just now. Try again." };
  }
}

export async function aiPasteAction(kind: PasteKind, text: string): Promise<{ fields?: Record<string, string>; error?: string }> {
  const s = await requireUser();
  const p = z.object({ kind: z.enum(PASTE_KINDS), text: z.string().trim().min(3).max(8000) }).safeParse({ kind, text });
  if (!p.success) return { error: text.length > 8000 ? "That's too long. Paste the part that matters." : "Paste or say something first." };
  try {
    return await readPaste(s, p.data.kind, p.data.text);
  } catch (e) {
    console.error("ai paste failed", e instanceof Error ? e.message : e);
    return { error: "Couldn't read that just now. Try again." };
  }
}
