import "server-only";
import type { AiProvider } from "../db/schema";
import { publicUrl } from "../seo/audit";

/**
 * One small adapter per AI provider, so companies can bring their own Claude, ChatGPT,
 * Gemini or Muse Spark key, or one from any OpenAI-compatible service (Kimi, DeepSeek…). Each call runs one model step (no streaming); the agent loop
 * in agent.ts runs tools between steps and streams progress to the browser.
 */

export type ToolCall = { id: string; name: string; args: Record<string, unknown> };
export type ChatMsg =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; toolCalls: ToolCall[]; raw?: unknown; provider?: AiProvider }
  | { role: "tool"; toolCallId: string; name: string; result: string; isError: boolean };
export type ToolSpec = { name: string; description: string; schema: Record<string, unknown> };
export type StepResult = { text: string; toolCalls: ToolCall[]; raw: unknown; usage: { input: number; output: number } };

export const PROVIDERS: Record<AiProvider, { label: string; company: string; keyHint: string; keyUrl: string; defaultModel?: string }> = {
  anthropic: { label: "Claude", company: "Anthropic", keyHint: "sk-ant-…", keyUrl: "https://console.anthropic.com/settings/keys", defaultModel: "claude-sonnet-5-5" },
  openai: { label: "ChatGPT", company: "OpenAI", keyHint: "sk-…", keyUrl: "https://platform.openai.com/api-keys" },
  google: { label: "Gemini", company: "Google", keyHint: "AIza…", keyUrl: "https://aistudio.google.com/apikey" },
  meta: { label: "Muse Spark", company: "Meta", keyHint: "Meta Model API key", keyUrl: "https://dev.meta.ai/", defaultModel: "muse-spark-1.3" },
  custom: { label: "Custom AI", company: "The AI provider", keyHint: "API key", keyUrl: "" },
};

/** Which AI to call. "custom" also needs the service's address. A saved ai_settings row fits. */
export type AiTarget = { provider: AiProvider; baseUrl?: string | null; providerName?: string | null };

export const targetLabel = (t: AiTarget) => t.providerName || PROVIDERS[t.provider].label;
const targetCompany = (t: AiTarget) => t.providerName || PROVIDERS[t.provider].company;

export class ProviderError extends Error {
  constructor(message: string, readonly status?: number, /** too busy or too slow right now, so another try may work */ readonly busy = false) {
    super(message);
  }
}

const BASE: Record<Exclude<AiProvider, "custom">, string> = {
  anthropic: "https://api.anthropic.com/v1",
  openai: "https://api.openai.com/v1",
  google: "https://generativelanguage.googleapis.com/v1beta",
  meta: "https://api.meta.ai/v1",
};

/** Local testing can point a provider at a fake server; never in production. */
async function base(t: AiTarget): Promise<string> {
  const p = t.provider;
  const override = process.env.NODE_ENV !== "production" ? process.env[`PM_AI_BASE_URL_${p.toUpperCase()}`] : undefined;
  if (override) return override;
  if (p !== "custom") return BASE[p];
  // The company typed this address, so never let it reach our own network.
  if (!t.baseUrl?.startsWith("https://") || !(await publicUrl(t.baseUrl))) throw new ProviderError("That API address can't be reached. Use the https:// address from your AI provider's documentation.");
  return t.baseUrl;
}

function headers(p: AiProvider, key: string): Record<string, string> {
  if (p === "anthropic") return { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" };
  if (p === "google") return { "x-goog-api-key": key, "content-type": "application/json" };
  return { authorization: `Bearer ${key}`, "content-type": "application/json" };
}

export async function call(t: AiTarget, key: string, path: string, body?: unknown, timeoutMs = 55_000) {
  const p = t.provider;
  const root = await base(t);
  let res: Response;
  try {
    res = await fetch(`${root}${path}`, {
      method: body ? "POST" : "GET",
      headers: headers(p, key),
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
      ...(p === "custom" ? { redirect: "error" as const } : {}),
    });
  } catch (e) {
    const timedOut = e instanceof Error && e.name === "TimeoutError";
    throw new ProviderError(timedOut ? `${targetLabel(t)} took too long to answer. Try again.` : `Couldn't reach ${targetCompany(t)}. Check your connection and try again.`, undefined, timedOut);
  }
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok) {
    const err = json.error as { message?: string } | string | undefined;
    const detail = ((typeof err === "string" ? err : err?.message) || (typeof json.message === "string" ? json.message : "")).replace(/\{[\s\S]*$/, "").trim().slice(0, 160);
    const who = targetCompany(t);
    if (res.status === 401 || res.status === 403) throw new ProviderError(`${who} rejected the API key. Check it in Settings → AI assistant, and that you picked the provider the key came from.`, res.status);
    if (res.status === 429) throw new ProviderError(`${who} says the key is over its limit or out of credit. ${detail}`.trim(), 429);
    if (res.status === 404) throw new ProviderError(`${who} couldn't find that model. Pick another model in Settings → AI assistant.`, 404);
    if (res.status >= 500) throw new ProviderError(`${who} is too busy right now. Wait a minute and try again, or pick another model in Settings → AI assistant.`, res.status, true);
    throw new ProviderError(`${who} returned an error (${res.status})${detail ? `: ${detail}` : "."}`, res.status);
  }
  return json;
}

/* ---------- models ---------- */

/** Check the key and list the chat models it can use, best first. */
export async function listModels(t: AiTarget, key: string): Promise<string[]> {
  const p = t.provider;
  if (p === "google") {
    const j = (await call(t, key, "/models?pageSize=1000", undefined, 15_000)) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
    return (j.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m) => m.name.replace(/^models\//, ""))
      .filter((id) => id.startsWith("gemini") && !/(embedding|tts|image|live|aqa|vision|learnlm|audio)/.test(id))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  }
  const j = (await call(t, key, "/models", undefined, 15_000)) as { data?: { id: string; created?: number }[] } | { id: string; created?: number }[];
  let rows = (Array.isArray(j) ? j : j.data) ?? [];
  if (p === "custom") rows = rows.filter((m) => m?.id && !/(embed|tts|whisper|transcri|image|moderation|rerank|guard)/i.test(m.id));
  if (p === "openai") {
    rows = rows
      .filter((m) => /^(gpt-|o\d|chatgpt-)/.test(m.id) && !/(audio|realtime|tts|transcribe|image|search|embedding|moderation|instruct|codex|dall)/.test(m.id))
      .sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
  }
  return rows.map((m) => m.id);
}

export function pickDefaultModel(p: AiProvider, models: string[]) {
  const d = PROVIDERS[p].defaultModel;
  return d && models.includes(d) ? d : models[0];
}

/* ---------- one model step ---------- */

/** Send one tiny message with a tool, to prove the key, address and model really work for Nova. */
export async function testModel(t: AiTarget, key: string, model: string) {
  const ping: ToolSpec = { name: "ping", description: "Connection test. No need to use it.", schema: { type: "object", properties: {} } };
  await runStep(t, key, model, "Reply with the word OK.", [{ role: "user", text: "Are you there?" }], [ping]);
}

export async function runStep(t: AiTarget, key: string, model: string, system: string, history: ChatMsg[], tools: ToolSpec[], timeoutMs?: number): Promise<StepResult> {
  if (t.provider === "anthropic") return anthropicStep(key, model, system, history, tools);
  if (t.provider === "google") return geminiStep(key, model, system, history, tools);
  return openAiStep(t, key, model, system, history, tools, timeoutMs);
}

/** Quick, capable writers in NVIDIA's free catalogue, for when the chosen model's queue is full. */
const NVIDIA_HOST = "https://integrate.api.nvidia.com";
const STAND_INS = [/mistral-(large|medium|small)/, /glm-.*flash/, /minimax-.*flash/, /nemotron-.*lightning/];

/**
 * Write one piece of text. If the AI is busy it tries again, and on NVIDIA (where every model is on
 * the same free key) it moves to another model rather than waiting in the queue.
 */
export async function writeText(t: AiTarget, key: string, model: string, system: string, prompt: string): Promise<{ text: string; model: string }> {
  const history: ChatMsg[] = [{ role: "user", text: prompt }];
  const nvidia = t.provider === "custom" && !!t.baseUrl?.startsWith(NVIDIA_HOST);
  const deadline = Date.now() + 100_000;
  const once = async (m: string, ms: number) => {
    const r = await runStep(t, key, m, system, history, [], ms);
    if (!r.text.trim()) throw new ProviderError(`${targetLabel(t)} didn't return any text. Try again.`, undefined, true);
    return { text: r.text, model: m };
  };
  let first: ProviderError;
  try {
    return await once(model, nvidia ? 40_000 : 55_000);
  } catch (e) {
    if (!(e instanceof ProviderError && e.busy)) throw e;
    first = e;
  }
  let next = [model];
  if (nvidia) {
    const all = await listModels(t, key).catch(() => []);
    next = STAND_INS.map((re) => all.find((m) => re.test(m) && m !== model)).filter((m) => m !== undefined);
  }
  for (const m of next) {
    const left = deadline - Date.now();
    if (left < 8_000) break;
    try {
      return await once(m, Math.min(left, 35_000));
    } catch (e) {
      if (!(e instanceof ProviderError)) throw e;
      if (e.status === 401 || e.status === 429) throw e;
    }
  }
  throw first;
}

function parseResult(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function anthropicStep(key: string, model: string, system: string, history: ChatMsg[], tools: ToolSpec[]): Promise<StepResult> {
  type Block = Record<string, unknown>;
  const messages: { role: "user" | "assistant"; content: Block[] }[] = [];
  const push = (role: "user" | "assistant", blocks: Block[]) => {
    const last = messages[messages.length - 1];
    if (last && last.role === role) last.content.push(...blocks);
    else messages.push({ role, content: blocks });
  };
  for (const m of history) {
    if (m.role === "user") push("user", [{ type: "text", text: m.text }]);
    else if (m.role === "tool") push("user", [{ type: "tool_result", tool_use_id: m.toolCallId, content: m.result, is_error: m.isError }]);
    else if (m.provider === "anthropic" && Array.isArray(m.raw)) push("assistant", m.raw as Block[]);
    else push("assistant", [...(m.text ? [{ type: "text", text: m.text }] : []), ...m.toolCalls.map((c) => ({ type: "tool_use", id: c.id, name: c.name, input: c.args }))]);
  }
  const j = (await call({ provider: "anthropic" }, key, "/messages", {
    model,
    max_tokens: 4096,
    system,
    messages,
    tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema })),
  })) as { content?: Block[]; usage?: { input_tokens?: number; output_tokens?: number } };
  const content = j.content ?? [];
  return {
    text: content.filter((b) => b.type === "text").map((b) => String(b.text ?? "")).join("\n").trim(),
    toolCalls: content.filter((b) => b.type === "tool_use").map((b) => ({ id: String(b.id), name: String(b.name), args: (b.input as Record<string, unknown>) ?? {} })),
    raw: content,
    usage: { input: j.usage?.input_tokens ?? 0, output: j.usage?.output_tokens ?? 0 },
  };
}

async function openAiStep(t: AiTarget, key: string, model: string, system: string, history: ChatMsg[], tools: ToolSpec[], timeoutMs?: number): Promise<StepResult> {
  const messages: Record<string, unknown>[] = [{ role: "system", content: system }];
  for (const m of history) {
    if (m.role === "user") messages.push({ role: "user", content: m.text });
    else if (m.role === "tool") messages.push({ role: "tool", tool_call_id: m.toolCallId, content: m.result });
    else {
      // Thinking models (DeepSeek, Kimi) want their own reasoning back after a tool call. Other services reject it.
      const raw = m.raw as { reasoning_content?: unknown; _baseUrl?: string } | undefined;
      const reasoning = t.provider === "custom" && m.provider === "custom" && m.toolCalls.length && raw?._baseUrl === t.baseUrl ? raw?.reasoning_content : undefined;
      messages.push({
        role: "assistant",
        content: m.text || null,
        ...(reasoning ? { reasoning_content: reasoning } : {}),
        ...(m.toolCalls.length ? { tool_calls: m.toolCalls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } })) } : {}),
      });
    }
  }
  const j = (await call(t, key, "/chat/completions", {
    model,
    messages,
    ...(tools.length ? { tools: tools.map((x) => ({ type: "function", function: { name: x.name, description: x.description, parameters: x.schema } })), tool_choice: "auto" } : {}),
  }, timeoutMs)) as { choices?: { message?: { content?: string | null; tool_calls?: { id: string; function: { name: string; arguments?: string } }[] } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const msg = j.choices?.[0]?.message;
  if (!msg) throw new ProviderError(`${targetLabel(t)} didn't return an answer. Try again.`);
  return {
    text: (msg.content ?? "").trim(),
    toolCalls: (msg.tool_calls ?? []).map((c) => {
      let args: Record<string, unknown> = {};
      try {
        args = c.function.arguments ? JSON.parse(c.function.arguments) : {};
      } catch {
        /* model sent broken JSON; the tool's validation will explain */
      }
      return { id: c.id, name: c.function.name, args };
    }),
    raw: t.provider === "custom" ? { ...msg, _baseUrl: t.baseUrl } : msg,
    usage: { input: j.usage?.prompt_tokens ?? 0, output: j.usage?.completion_tokens ?? 0 },
  };
}

async function geminiStep(key: string, model: string, system: string, history: ChatMsg[], tools: ToolSpec[]): Promise<StepResult> {
  type Part = Record<string, unknown>;
  const contents: { role: "user" | "model"; parts: Part[] }[] = [];
  const push = (role: "user" | "model", parts: Part[]) => {
    const last = contents[contents.length - 1];
    if (last && last.role === role) last.parts.push(...parts);
    else contents.push({ role, parts });
  };
  // Gemini needs its own signed function calls replayed as-is. Tool calls made earlier by another
  // provider have no signature, so they are passed as plain text instead.
  const native = new Set<string>();
  for (const m of history) {
    if (m.role === "user") push("user", [{ text: m.text }]);
    else if (m.role === "tool") {
      if (native.has(m.toolCallId))
        push("user", [{ functionResponse: { ...(m.toolCallId.startsWith("gem_") ? {} : { id: m.toolCallId }), name: m.name, response: { result: parseResult(m.result), ...(m.isError ? { error: true } : {}) } } }]);
      else push("user", [{ text: `Result of ${m.name}${m.isError ? " (error)" : ""}: ${m.result}` }]);
    } else if (m.provider === "google" && m.raw && typeof m.raw === "object" && Array.isArray((m.raw as { parts?: unknown }).parts)) {
      m.toolCalls.forEach((c) => native.add(c.id));
      push("model", (m.raw as { parts: Part[] }).parts);
    } else {
      const calls = m.toolCalls.map((c) => ({ text: `(I used the ${c.name} tool with ${JSON.stringify(c.args)})` }));
      const parts = [...(m.text ? [{ text: m.text }] : []), ...calls];
      if (parts.length) push("model", parts);
    }
  }
  const j = (await call({ provider: "google" }, key, `/models/${encodeURIComponent(model)}:generateContent`, {
    systemInstruction: { parts: [{ text: system }] },
    contents,
    tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.schema })) }],
  })) as { candidates?: { content?: { role?: string; parts?: Part[] }; finishReason?: string }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } };
  const cand = j.candidates?.[0];
  const parts = cand?.content?.parts;
  if (!parts) throw new ProviderError(`Gemini didn't return an answer${cand?.finishReason ? ` (${cand.finishReason})` : ""}. Try rephrasing.`);
  return {
    text: parts
      .filter((pt) => typeof pt.text === "string" && !pt.thought)
      .map((pt) => String(pt.text))
      .join("\n")
      .trim(),
    toolCalls: parts
      .filter((pt) => pt.functionCall)
      .map((pt, i) => {
        const fc = pt.functionCall as { id?: string; name: string; args?: Record<string, unknown> };
        return { id: fc.id ?? `gem_${i}_${Math.random().toString(36).slice(2, 8)}`, name: fc.name, args: fc.args ?? {} };
      }),
    raw: { role: "model", parts },
    usage: { input: j.usageMetadata?.promptTokenCount ?? 0, output: j.usageMetadata?.candidatesTokenCount ?? 0 },
  };
}
