import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanBaseUrl, providerOfKey } from "@/lib/ai-presets";
import { listModels, pickDefaultModel, ProviderError, runStep, writeText, type AiTarget } from "@/server/ai/providers";

vi.mock("node:dns/promises", () => ({ lookup: async () => [{ address: "93.184.216.34" }] }));
const kimi: AiTarget = { provider: "custom", providerName: "Kimi", baseUrl: "https://api.moonshot.ai/v1" };
const reply = (body: unknown, status = 200) => {
  const f = vi.fn(async (..._args: [string, RequestInit]) => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", f);
  return f;
};
afterEach(() => vi.unstubAllGlobals());

describe("custom AI providers", () => {
  it("tidies pasted addresses and refuses unsafe ones", () => {
    expect(cleanBaseUrl(" https://api.deepseek.com/v1/chat/completions ")).toBe("https://api.deepseek.com/v1");
    expect(cleanBaseUrl("https://api.deepseek.com/")).toBe("https://api.deepseek.com");
    for (const bad of ["http://api.x.ai/v1", "https://u:p@x.ai", "https://x.ai:8443", "nope"]) expect(cleanBaseUrl(bad)).toBeNull();
  });

  it("sends the key to the provider's address only, without following redirects", async () => {
    const f = reply({ data: [{ id: "kimi-chat" }, { id: "text-embedding" }] });
    expect(await listModels(kimi, "k")).toEqual(["kimi-chat"]);
    expect(f.mock.calls[0][0]).toBe("https://api.moonshot.ai/v1/models");
    expect(f.mock.calls[0][1].redirect).toBe("error");
  });

  it("never calls private addresses", async () => {
    const f = reply({});
    for (const baseUrl of ["https://127.0.0.1", "https://169.254.169.254/latest", "https://localhost", "http://api.x.ai"]) await expect(listModels({ ...kimi, baseUrl }, "k")).rejects.toBeInstanceOf(ProviderError);
    expect(f).not.toHaveBeenCalled();
  });

  it("leaves tools out when there are none, and replays reasoning only to the service it came from", async () => {
    const f = reply({ choices: [{ message: { content: "", reasoning_content: "hmm", tool_calls: [{ id: "1", function: { name: "x", arguments: "{}" } }] } }] });
    const r = await runStep(kimi, "k", "m", "s", [{ role: "user", text: "hi" }], []);
    expect(JSON.parse(f.mock.calls[0][1].body as string)).not.toHaveProperty("tools");
    const history = [{ role: "user" as const, text: "hi" }, { role: "assistant" as const, text: "", toolCalls: r.toolCalls, raw: r.raw, provider: "custom" as const }];
    await runStep(kimi, "k", "m", "s", history, []);
    await runStep({ ...kimi, baseUrl: "https://api.mistral.ai/v1" }, "k", "m", "s", history, []);
    expect(f.mock.calls[1][1].body).toContain("reasoning_content");
    expect(f.mock.calls[2][1].body).not.toContain("reasoning_content");
  });

  it("moves to another NVIDIA model when the chosen one is overloaded, and never shows raw JSON", async () => {
    const nvidia: AiTarget = { provider: "custom", providerName: "NVIDIA", baseUrl: "https://integrate.api.nvidia.com/v1" };
    const busy = () => new Response(JSON.stringify({ message: "queue limit reached", type: "Overloaded", code: 503 }), { status: 503 });
    let otherWorks = true;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith("/models")) return new Response(JSON.stringify({ data: [{ id: "moonshotai/kimi-k3.1-pro" }, { id: "mistralai/mistral-large-4" }] }));
      return otherWorks && JSON.parse(init.body as string).model.startsWith("mistralai") ? new Response(JSON.stringify({ choices: [{ message: { content: "Hello" } }] })) : busy();
    }));
    expect(await writeText({ ...nvidia, key: "k", model: "moonshotai/kimi-k3.1-pro" }, "s", "p")).toEqual({ text: "Hello", model: "mistralai/mistral-large-4", by: "NVIDIA" });
    otherWorks = false;
    await expect(writeText({ ...nvidia, key: "k", model: "moonshotai/kimi-k3.1-pro" }, "s", "p")).rejects.toThrow(/^NVIDIA is too busy right now[^{]*$/);
  });

  const groq = { provider: "custom" as const, providerName: "Groq", baseUrl: "https://api.groq.com/openai/v1", key: "g", model: "openai/gpt-oss-120b" };
  const ok = () => new Response(JSON.stringify({ choices: [{ message: { content: "Hello" } }] }));

  it("starts Groq on its best model", () => {
    expect(pickDefaultModel(groq, ["allam-2-7b", "llama-3.3-70b-versatile", "openai/gpt-oss-120b"])).toBe("openai/gpt-oss-120b");
  });

  it("tells DeepSeek not to think at length over a headline", async () => {
    const f = reply({ choices: [{ message: { content: "Hello" } }] });
    await writeText({ provider: "custom", providerName: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", key: "d", model: "deepseek-v4-pro" }, "s", "p");
    expect(JSON.parse(f.mock.calls[0][1].body as string).thinking).toEqual({ type: "disabled" });
  });

  it("waits out a short Groq limit", async () => {
    let n = 0;
    vi.stubGlobal("fetch", vi.fn(async () => (n++ ? ok() : new Response("{}", { status: 429, headers: { "retry-after": "0.01" } }))));
    expect((await writeText(groq, "s", "p")).text).toBe("Hello");
  });

  it("uses the backup AI, with its own key, when the first is at its limit", async () => {
    const f = vi.fn(async (url: string, init: RequestInit) => (url.startsWith(groq.baseUrl) ? new Response("{}", { status: 429 }) : (void init, ok())));
    vi.stubGlobal("fetch", f);
    const r = await writeText({ ...groq, backup: { ...kimi, key: "b", model: "kimi" } }, "s", "p");
    expect(r).toEqual({ text: "Hello", model: "kimi", by: "Kimi" });
    expect((f.mock.calls[1][1].headers as Record<string, string>).authorization).toBe("Bearer b");
  });

  it("recognises whose key was pasted", () => {
    expect(providerOfKey(" nvapi-x")).toBe("nvidia");
    expect(providerOfKey("sk-or-x")).toBe("openrouter");
    expect(providerOfKey("sk-x")).toBeNull();
  });

  it("names the provider when the key is rejected", async () => {
    reply({ error: { message: "bad" } }, 401);
    await expect(listModels(kimi, "k")).rejects.toThrow(/^Kimi rejected the API key/);
  });
});
