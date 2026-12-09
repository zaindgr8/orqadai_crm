/** Brochure designs. Each has its own cover, fonts and colours; the brand colour can be changed. */
export const DESIGNS = {
  classic: { label: "Classic", hint: "Clean and white", accent: "#b8431f", paper: "#ffffff", ink: "#16181d", dark: false },
  noir: { label: "Noir", hint: "Dark luxury", accent: "#c8a86b", paper: "#101115", ink: "#f4f1ea", dark: true },
  editorial: { label: "Editorial", hint: "Warm magazine", accent: "#9a5b3c", paper: "#faf6ef", ink: "#2a2420", dark: false },
} as const;
export type BrochureDesign = keyof typeof DESIGNS;
export const isDesign = (v: unknown): v is BrochureDesign => typeof v === "string" && v in DESIGNS;
export const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/** The words AI writes. */
export type BrochureCopy = {
  tagline?: string;
  highlights?: { title: string; text: string }[];
  about?: string;
  location?: string;
};

/** White or black, whichever reads better on this colour. */
export function onColor(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? "#16181d" : "#ffffff";
}

const NUM = /\d[\d,]*(?:\.\d+)?/g;
const numbers = (s: string) => (s.match(NUM) ?? []).map((n) => String(Number(n.replace(/,/g, ""))));
/** Sales claims an agent must not print. */
const CLAIMS = /guarante|\bROI\b|return on investment|rental yield|\byields?\b|capital (growth|appreciation|gain)|risk[- ]free|best investment/i;

/** Is this text free of made-up numbers and forbidden claims? `facts` is all the AI was given. */
export function trustworthy(text: string, facts: string) {
  if (CLAIMS.test(text)) return false;
  const known = new Set(numbers(facts));
  return numbers(text).every((n) => known.has(n));
}

/** Keep only the sentences that pass `trustworthy`, preserving paragraphs. */
export function keepTrustworthy(text: string, facts: string) {
  return text
    .split(/\n+/)
    .map((p) => (p.match(/(?:[^.!?]|[.!?](?=\S))+[.!?]*\s*/g) ?? []).filter((s) => trustworthy(s, facts)).join("").trim())
    .filter(Boolean)
    .join("\n\n");
}
