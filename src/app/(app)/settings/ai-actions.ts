"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { encryptSecret } from "@/server/ai/crypto";
import { loadAiConfig } from "@/server/ai/agent";
import { cleanBaseUrl } from "@/lib/ai-presets";
import { listModels, pickDefaultModel, PROVIDERS, ProviderError, targetLabel, testModel, type AiTarget } from "@/server/ai/providers";

export type AiKeyState = { choice?: string; models?: string[]; model?: string; error?: string; saved?: boolean } | undefined;

const provider = z.enum(schema.aiProviderEnum.enumValues);
const keyField = z
  .string()
  .trim()
  .max(500)
  .transform((v) => v.replace(/\s+/g, ""))
  .optional();

/** Read which AI the form is about. Returns a message when something is missing. */
function readTarget(fd: FormData): AiTarget | string {
  const p = provider.safeParse(fd.get("provider"));
  if (!p.success) return "Pick an AI provider.";
  if (p.data !== "custom") return { provider: p.data, baseUrl: null, providerName: null };
  const baseUrl = cleanBaseUrl(String(fd.get("baseUrl") ?? "").slice(0, 300));
  if (!baseUrl) return "Enter the provider's API address. It starts with https://";
  const providerName = String(fd.get("providerName") ?? "").trim().slice(0, 40) || new URL(baseUrl).hostname;
  return { provider: "custom", baseUrl, providerName };
}

/** The typed key, or the saved one. A saved key is only ever sent to the address it was saved for. */
async function keyFor(orgId: string, t: AiTarget, typed?: string) {
  if (typed) return typed;
  const cfg = await loadAiConfig(orgId).catch(() => null);
  return cfg && cfg.provider === t.provider && (cfg.baseUrl ?? null) === (t.baseUrl ?? null) ? cfg.key : null;
}

const needKey = (t: AiTarget) => `Paste your ${t.providerName || PROVIDERS[t.provider].company} API key.`;
const problem = (e: unknown) => (e instanceof ProviderError ? e.message : "Couldn't check the key. Try again.");

/** Check a key with the provider and list the models it can use. Nothing is saved. */
export async function checkAiKeyAction(_: AiKeyState, formData: FormData): Promise<AiKeyState> {
  const choice = String(formData.get("choice") ?? "");
  const session = await requireUser();
  if (!canManage(session.user.role)) return { choice, error: "Only owners and managers can set up the AI assistant." };
  const t = readTarget(formData);
  if (typeof t === "string") return { choice, error: t };
  const typed = keyField.safeParse(formData.get("key") ?? undefined);
  const key = typed.success ? await keyFor(session.org.id, t, typed.data) : null;
  if (!key) return { choice, error: needKey(t) };
  try {
    const models = await listModels(t, key);
    if (models.length === 0 && t.provider !== "custom") return { choice, error: "The key works, but it has no chat models. Check the key's project or plan." };
    // A long list (OpenRouter has hundreds) has no sensible first pick, so the person chooses.
    return { choice, models, model: t.provider === "custom" && models.length > 20 ? "" : pickDefaultModel(t.provider, models) };
  } catch (e) {
    // Some services don't list their models. The person types the name, and saving tests it.
    if (t.provider === "custom" && e instanceof ProviderError && (e.status === 404 || e.status === 405)) return { choice, models: [] };
    return { choice, error: problem(e) };
  }
}

const SaveForm = z.object({ model: z.string().trim().min(1, "Pick a model").max(120), key: keyField });

export async function saveAiSettingsAction(_: AiKeyState, formData: FormData): Promise<AiKeyState> {
  const choice = String(formData.get("choice") ?? "");
  const session = await requireUser();
  if (!canManage(session.user.role)) return { choice, error: "Only owners and managers can set up the AI assistant." };
  const t = readTarget(formData);
  if (typeof t === "string") return { choice, error: t };
  const parsed = SaveForm.safeParse({ model: formData.get("model"), key: formData.get("key") ?? undefined });
  if (!parsed.success) return { choice, error: parsed.error.issues[0]?.message ?? "Check the form." };
  const { model } = parsed.data;
  const key = await keyFor(session.org.id, t, parsed.data.key);
  if (!key) return { choice, error: needKey(t) };
  try {
    if (t.provider === "custom") await testModel(t, key, model);
    else if (parsed.data.key) await listModels(t, key);
  } catch (e) {
    return { choice, error: t.provider === "custom" ? `${targetLabel(t)} test failed. ${problem(e)}` : problem(e) };
  }

  const [current] = await db.select({ autoAct: schema.aiSettings.autoAct }).from(schema.aiSettings).where(eq(schema.aiSettings.orgId, session.org.id)).limit(1);
  const autoAct = session.user.role === "owner" ? formData.get("autoAct") === "on" : (current?.autoAct ?? false);
  const values = { provider: t.provider, providerName: t.providerName ?? null, baseUrl: t.baseUrl ?? null, model, encryptedKey: encryptSecret(key), keyLast4: key.slice(-4), autoAct, updatedById: session.user.id, updatedAt: new Date() };
  await db.insert(schema.aiSettings).values({ orgId: session.org.id, ...values }).onConflictDoUpdate({ target: schema.aiSettings.orgId, set: values });
  revalidatePath("/settings");
  revalidatePath("/assistant");
  return { choice, model, saved: true };
}

export async function removeAiSettingsAction() {
  const session = await requireUser();
  if (!canManage(session.user.role)) return;
  await db.delete(schema.aiSettings).where(eq(schema.aiSettings.orgId, session.org.id));
  revalidatePath("/settings");
}
