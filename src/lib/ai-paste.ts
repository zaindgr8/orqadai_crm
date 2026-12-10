/** Forms that can be filled from pasted or spoken words. */
export const PASTE_KINDS = ["lead", "deal", "log"] as const;
export type PasteKind = (typeof PASTE_KINDS)[number];

/** Pulls the JSON object out of an AI answer and keeps only known fields, as form text. */
export function pasteFields(answer: string, allowed: Record<string, readonly string[] | "number" | "text" | "when">): Record<string, string> {
  const from = answer.indexOf("{");
  const to = answer.lastIndexOf("}");
  if (from < 0 || to < from) return {};
  let data: unknown;
  try {
    data = JSON.parse(answer.slice(from, to + 1));
  } catch {
    return {};
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  const out: Record<string, string> = {};
  for (const [key, rule] of Object.entries(allowed)) {
    const raw = (data as Record<string, unknown>)[key];
    if (typeof raw !== "string" && typeof raw !== "number") continue;
    const v = String(raw).trim();
    if (!v || /^(null|unknown|n\/a)$/i.test(v)) continue;
    if (rule === "number") {
      const n = Number(v.replace(/[,\s]|aed/gi, ""));
      if (Number.isFinite(n) && n >= 0) out[key] = String(n);
    } else if (rule === "when") {
      if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v)) out[key] = v;
    } else if (rule === "text") out[key] = v.slice(0, 2000);
    else if (rule.includes(v)) out[key] = v;
  }
  return out;
}
