/**
 * AI services that speak the same format as ChatGPT ("OpenAI-compatible"). They all use the
 * "custom" provider; a preset only fills in the name and address. Safe to import in the browser.
 */
export type AiPreset = { id: string; label: string; company: string; baseUrl: string; keyUrl: string };

export const AI_PRESETS: AiPreset[] = [
  { id: "kimi", label: "Kimi", company: "Moonshot AI", baseUrl: "https://api.moonshot.ai/v1", keyUrl: "https://platform.kimi.ai" },
  { id: "deepseek", label: "DeepSeek", company: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", keyUrl: "https://platform.deepseek.com/api_keys" },
  { id: "grok", label: "Grok", company: "xAI", baseUrl: "https://api.x.ai/v1", keyUrl: "https://console.x.ai" },
  { id: "qwen", label: "Qwen", company: "Alibaba Cloud", baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", keyUrl: "https://modelstudio.console.alibabacloud.com" },
  { id: "mistral", label: "Mistral", company: "Mistral AI", baseUrl: "https://api.mistral.ai/v1", keyUrl: "https://console.mistral.ai/api-keys" },
  { id: "groq", label: "Groq", company: "Groq", baseUrl: "https://api.groq.com/openai/v1", keyUrl: "https://console.groq.com/keys" },
  { id: "nvidia", label: "NVIDIA", company: "Kimi, DeepSeek, Llama and more", baseUrl: "https://integrate.api.nvidia.com/v1", keyUrl: "https://build.nvidia.com" },
  { id: "openrouter", label: "OpenRouter", company: "Hundreds of models", baseUrl: "https://openrouter.ai/api/v1", keyUrl: "https://openrouter.ai/settings/keys" },
];

/** Which provider a key belongs to, when its first letters give it away. */
export function providerOfKey(key: string): string | null {
  const prefixes: [string, string][] = [["sk-ant-", "anthropic"], ["sk-or-", "openrouter"], ["sk-proj-", "openai"], ["nvapi-", "nvidia"], ["gsk_", "groq"], ["xai-", "grok"], ["AIza", "google"]];
  return prefixes.find(([p]) => key.trim().startsWith(p))?.[1] ?? null;
}

/** Tidy a pasted API address. Returns null when it isn't a plain https address. */
export function cleanBaseUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  return `${u.origin}${u.pathname.replace(/\/+$/, "").replace(/\/(chat\/completions|models)$/, "")}`;
}
