import type { aiWriteAction } from "@/app/(app)/ai-write-action";
import type { aiInsightAction, aiPasteAction } from "@/app/(app)/ai-insight-action";
import type { writeBrochureAction } from "@/app/(app)/(crm)/offplan/brochure-actions";

type Tasks = { write: typeof aiWriteAction; insight: typeof aiInsightAction; paste: typeof aiPasteAction; brochure: typeof writeBrochureAction };

/** Ask the AI from the browser. Several can run at once (see api/ai/[task]). Never throws. */
export async function askAiTask<T extends keyof Tasks>(task: T, ...args: Parameters<Tasks[T]>): Promise<Partial<Awaited<ReturnType<Tasks[T]>>> & { error?: string }> {
  const fail = (error: string) => ({ error }) as Partial<Awaited<ReturnType<Tasks[T]>>> & { error?: string };
  let res: Response;
  try {
    res = await fetch(`/api/ai/${task}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(args) });
  } catch {
    return fail("Couldn't connect. Check your internet, refresh the page and try again.");
  }
  try {
    return await res.json();
  } catch {
    return fail(res.status === 504 ? "That took too long. Try again." : "Something went wrong. Refresh the page and try again.");
  }
}
