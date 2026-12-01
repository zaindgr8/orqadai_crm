"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { encryptSecret } from "@/server/ai/crypto";
import { loadAiConfig } from "@/server/ai/agent";
import { listModels, pickDefaultModel, PROVIDERS, ProviderError } from "@/server/ai/providers";

export type AiKeyState = { provider?: schema.AiProvider; models?: string[]; model?: string; error?: string; saved?: boolean } | undefined;

const provider = z.enum(schema.aiProviderEnum.enumValues);
const keyField = z
  .string()
  .trim()
  .max(500)
  .transform((v) => v.replace(/\s+/g, ""))
  .optional();

async function keyFor(orgId: string, p: schema.AiProvider, typed?: string) {
  if (typed) return typed;
  const cfg = await loadAiConfig(orgId).catch(() => null);
  return cfg && cfg.provider === p ? cfg.key : null;
}

/** Check a key with the provider and list the models it can use. Nothing is saved. */
export async function checkAiKeyAction(_: AiKeyState, formData: FormData): Promise<AiKeyState> {
  const session = await requireUser();
  if (!canManage(session.user.role)) return { error: "Only owners and managers can set up the AI assistant." };
  const p = provider.safeParse(formData.get("provider"));
  if (!p.success) return { error: "Pick an AI provider." };
  const key = await keyFor(session.org.id, p.data, keyField.parse(formData.get("key") ?? undefined));
  if (!key) return { provider: p.data, error: `Paste your ${PROVIDERS[p.data].company} API key.` };
  try {
    const models = await listModels(p.data, key);
    if (models.length === 0) return { provider: p.data, error: "The key works, but it has no chat models. Check the key's project or plan." };
    return { provider: p.data, models, model: pickDefaultModel(p.data, models) };
  } catch (e) {
    return { provider: p.data, error: e instanceof ProviderError ? e.message : "Couldn't check the key. Try again." };
  }
}

const SaveForm = z.object({ provider, model: z.string().trim().min(1, "Pick a model").max(120), key: keyField });

export async function saveAiSettingsAction(_: AiKeyState, formData: FormData): Promise<AiKeyState> {
  const session = await requireUser();
  if (!canManage(session.user.role)) return { error: "Only owners and managers can set up the AI assistant." };
  const parsed = SaveForm.safeParse({ provider: formData.get("provider"), model: formData.get("model"), key: formData.get("key") ?? undefined });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const { provider: p, model } = parsed.data;
  const key = await keyFor(session.org.id, p, parsed.data.key);
  if (!key) return { provider: p, error: `Paste your ${PROVIDERS[p].company} API key.` };
  if (parsed.data.key) {
    try {
      await listModels(p, key);
    } catch (e) {
      return { provider: p, error: e instanceof ProviderError ? e.message : "Couldn't check the key. Try again." };
    }
  }

  const [current] = await db.select({ autoAct: schema.aiSettings.autoAct }).from(schema.aiSettings).where(eq(schema.aiSettings.orgId, session.org.id)).limit(1);
  const autoAct = session.user.role === "owner" ? formData.get("autoAct") === "on" : (current?.autoAct ?? false);
  const values = { provider: p, model, encryptedKey: encryptSecret(key), keyLast4: key.slice(-4), autoAct, updatedById: session.user.id, updatedAt: new Date() };
  await db.insert(schema.aiSettings).values({ orgId: session.org.id, ...values }).onConflictDoUpdate({ target: schema.aiSettings.orgId, set: values });
  revalidatePath("/settings");
  revalidatePath("/assistant");
  return { provider: p, model, saved: true };
}

export async function removeAiSettingsAction() {
  const session = await requireUser();
  if (!canManage(session.user.role)) return;
  await db.delete(schema.aiSettings).where(eq(schema.aiSettings.orgId, session.org.id));
  revalidatePath("/settings");
}
