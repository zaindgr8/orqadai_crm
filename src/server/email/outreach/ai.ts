import "server-only";
import { loadAiConfig } from "@/server/ai/agent";
import { ProviderError, runStep } from "@/server/ai/providers";
import type { EmailStep } from "@/server/db/schema";

const SYSTEM = [
  "You write short outreach email sequences for a real estate company in the UAE.",
  "Write like a helpful person, not a marketer: plain words, short sentences, one clear ask per email.",
  "Rules:",
  "- Email 1: under 110 words. Later emails: under 70 words and add something new (a fact, a listing type, a question), never just 'following up'.",
  "- Open with {{firstName}}. Sign off with {{senderName}}. You may also use {{area}} and {{propertyType}} when the brief says the leads have them.",
  "- No links, no prices you weren't given, no promises about returns, no emojis, no em dashes, no ALL CAPS, no 'I hope this email finds you well'.",
  "- Subjects: 2 to 6 words, lower-case like a person types, no clickbait.",
  "- The last email closes the loop politely and makes it easy to say no.",
  'Answer with JSON only: {"steps":[{"subject":"…","body":"…","delayDays":0}, …]}. The first delayDays is 0; later ones are days after the email before (3 to 5).',
].join("\n");

/** Write a campaign's email steps from its brief, with the person's or company's AI key. */
export async function writeSequence(orgId: string, userId: string, brief: string, count: number): Promise<{ steps: EmailStep[] } | { error: string }> {
  const ai = await loadAiConfig(orgId, userId);
  if (!ai) return { error: "Connect an AI provider first in Settings → AI assistant." };
  const n = Math.min(5, Math.max(1, count));
  try {
    const r = await runStep(ai, ai.key, ai.model, SYSTEM, [{ role: "user", text: `Brief:\n${brief.trim()}\n\nWrite ${n} email${n > 1 ? "s" : ""}.` }], []);
    const m = r.text.match(/\{[\s\S]*\}/);
    const parsed = m ? (JSON.parse(m[0]) as { steps?: Partial<EmailStep>[] }) : {};
    const steps = (parsed.steps ?? [])
      .filter((s) => s.subject && s.body)
      .slice(0, n)
      .map((s, i) => ({ subject: String(s.subject).trim(), body: String(s.body).trim().replace(/—/g, ","), delayDays: i === 0 ? 0 : Math.min(14, Math.max(1, Number(s.delayDays) || 3)) }));
    return steps.length ? { steps } : { error: "The AI didn't return any emails. Try again, or add more detail to the brief." };
  } catch (e) {
    return { error: e instanceof ProviderError ? e.message : "Couldn't write the emails. Try again." };
  }
}
