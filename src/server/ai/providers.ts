import "server-only";
import type { AiProvider } from "../db/schema";

/**
 * One small adapter per AI provider, so companies can bring their own Claude, ChatGPT,
 * Gemini or Muse Spark key. Each call runs one model step (no streaming); the agent loop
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
};

export class ProviderError extends Error {}

const BASE: Record<AiProvider, string> = {
  anthropic: "https://api.anthropic.com/v1",
  openai: "https://api.openai.com/v1",
  google: "https://generativelanguage.googleapis.com/v1beta",
  meta: "https://api.meta.ai/v1",
};

/** Local testing can point a provider at a fake server; never in production. */
function base(p: AiProvider) {
  const override = process.env.NODE_ENV !== "production" ? process.env[`PM_AI_BASE_URL_${p.toUpperCase()}`] : undefined;
  return override || BASE[p];
}

function headers(p: AiProvider, key: string): Record<string, string> {
  if (p === "anthropic") return { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" };
  if (p === "google") return { "x-goog-api-key": key, "content-type": "application/json" };
  return { authorization: `Bearer ${key}`, "content-type": "application/json" };
}

export async function call(p: AiProvider, key: string, path: string, body?: unknown, timeoutMs = 55_000) {
  let res: Response;
  try {
    res = await fetch(`${base(p)}${path}`, {
      method: body ? "POST" : "GET",
      headers: headers(p, key),
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (e) {
    const timedOut = e instanceof Error && e.name === "TimeoutError";
    throw new ProviderError(timedOut ? `${PROVIDERS[p].label} took too long to answer. Try again.` : `Couldn't reach ${PROVIDERS[p].company}. Check your connection and try again.`);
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
    const detail = (typeof err === "string" ? err : err?.message) || text.slice(0, 200);
    const who = `${PROVIDERS[p].company}`;
    if (res.status === 401 || res.status === 403) throw new ProviderError(`${who} rejected the API key. Check it in Settings → AI assistant.`);
    if (res.status === 429) throw new ProviderError(`${who} says the key is over its limit or out of credit. ${detail}`.trim());
    if (res.status === 404) throw new ProviderError(`${who} couldn't find that model. Pick another model in Settings → AI assistant.`);
    throw new ProviderError(`${who} returned an error (${res.status}): ${detail}`);
  }
  return json;
}

/* ---------- models ---------- */

/** Check the key and list the chat models it can use, best first. */
export async function listModels(p: AiProvider, key: string): Promise<string[]> {
  if (p === "google") {
    const j = (await call(p, key, "/models?pageSize=1000", undefined, 15_000)) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
    return (j.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m) => m.name.replace(/^models\//, ""))
      .filter((id) => id.startsWith("gemini") && !/(embedding|tts|image|live|aqa|vision|learnlm|audio)/.test(id))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  }
  const j = (await call(p, key, "/models", undefined, 15_000)) as { data?: { id: string; created?: number }[] };
  let rows = j.data ?? [];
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

export async function runStep(p: AiProvider, key: string, model: string, system: string, history: ChatMsg[], tools: ToolSpec[]): Promise<StepResult> {
  if (p === "anthropic") return anthropicStep(key, model, system, history, tools);
  if (p === "google") return geminiStep(key, model, system, history, tools);
  return openAiStep(p, key, model, system, history, tools);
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
  const j = (await call("anthropic", key, "/messages", {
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

async function openAiStep(p: AiProvider, key: string, model: string, system: string, history: ChatMsg[], tools: ToolSpec[]): Promise<StepResult> {
  const messages: Record<string, unknown>[] = [{ role: "system", content: system }];
  for (const m of history) {
    if (m.role === "user") messages.push({ role: "user", content: m.text });
    else if (m.role === "tool") messages.push({ role: "tool", tool_call_id: m.toolCallId, content: m.result });
    else
      messages.push({
        role: "assistant",
        content: m.text || null,
        ...(m.toolCalls.length ? { tool_calls: m.toolCalls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } })) } : {}),
      });
  }
  const j = (await call(p, key, "/chat/completions", {
    model,
    messages,
    tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.schema } })),
    tool_choice: "auto",
  })) as { choices?: { message?: { content?: string | null; tool_calls?: { id: string; function: { name: string; arguments?: string } }[] } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const msg = j.choices?.[0]?.message;
  if (!msg) throw new ProviderError(`${PROVIDERS[p].label} didn't return an answer. Try again.`);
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
    raw: msg,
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
  const j = (await call("google", key, `/models/${encodeURIComponent(model)}:generateContent`, {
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
