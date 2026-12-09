"use server";

import { z } from "zod";
import { requireUser } from "@/server/auth";
import { writeField } from "@/server/ai/write";
import { WRITE_KINDS } from "@/lib/ai-write";

const Input = z.object({
  kind: z.enum(WRITE_KINDS),
  current: z.string().max(6000).optional(),
  fields: z.record(z.string().max(60), z.string().max(2000)).refine((f) => Object.keys(f).length <= 40),
  leadId: z.uuid().optional(),
  reellyId: z.number().int().positive().optional(),
});
export type AiWriteInput = z.input<typeof Input>;

export async function aiWriteAction(input: AiWriteInput): Promise<{ text?: string; error?: string }> {
  const s = await requireUser();
  const p = Input.safeParse(input);
  if (!p.success) return { error: "There is too much text in this form for the AI." };
  try {
    return await writeField(s, p.data.kind, p.data);
  } catch (e) {
    console.error("ai write failed", e instanceof Error ? e.message : e);
    return { error: "Couldn't write that just now. Try again." };
  }
}
