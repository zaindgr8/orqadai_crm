import "server-only";
import { call, ProviderError, targetLabel, visionModel, type AiTarget } from "./providers";

/**
 * Read one document (PDF or photo) with the company's own AI key and return the JSON the
 * prompt asks for. Claude, ChatGPT and Gemini all read PDFs and images directly.
 */
export async function readDocument(
  t: AiTarget,
  key: string,
  model: string,
  prompt: string,
  file: { mime: string; base64: string; name: string },
): Promise<Record<string, unknown>> {
  const p = t.provider;
  const isPdf = file.mime === "application/pdf";
  let text = "";
  if (p === "anthropic") {
    const j = (await call({ provider: "anthropic" }, key, "/messages", {
      model,
      max_tokens: 2048,
      messages: [{
        role: "user",
        content: [
          { type: isPdf ? "document" : "image", source: { type: "base64", media_type: file.mime, data: file.base64 } },
          { type: "text", text: prompt },
        ],
      }],
    }, 90_000)) as { content?: { type: string; text?: string }[] };
    text = (j.content ?? []).map((b) => b.text ?? "").join("");
  } else if (p === "openai" || p === "custom") {
    if (p === "custom" && isPdf) throw new ProviderError(`${targetLabel(t)} can't read PDFs here. Upload a photo instead, or use Claude, ChatGPT or Gemini in Settings → AI assistant.`);
    const part = isPdf
      ? { type: "file", file: { filename: file.name || "form-a.pdf", file_data: `data:${file.mime};base64,${file.base64}` } }
      : { type: "image_url", image_url: { url: `data:${file.mime};base64,${file.base64}` } };
    const j = (await call(t, key, "/chat/completions", {
      model: await visionModel(t, key, model),
      ...(p === "openai" ? { response_format: { type: "json_object" } } : {}),
      messages: [{ role: "user", content: [part, { type: "text", text: prompt }] }],
    }, 90_000)) as { choices?: { message?: { content?: string } }[] };
    text = j.choices?.[0]?.message?.content ?? "";
  } else if (p === "google") {
    const j = (await call({ provider: "google" }, key, `/models/${encodeURIComponent(model)}:generateContent`, {
      contents: [{ role: "user", parts: [{ inline_data: { mime_type: file.mime, data: file.base64 } }, { text: prompt }] }],
      generationConfig: { responseMimeType: "application/json" },
    }, 90_000)) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    text = (j.candidates?.[0]?.content?.parts ?? []).map((x) => x.text ?? "").join("");
  } else {
    throw new ProviderError(`${targetLabel(t)} can't read documents yet. Use Claude, ChatGPT or Gemini in Settings → AI assistant.`);
  }
  const m = text.match(/\{[\s\S]*\}/);
  try {
    return m ? (JSON.parse(m[0]) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
