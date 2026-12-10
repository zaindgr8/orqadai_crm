import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, orgHasAccess } from "@/server/auth";
import { aiWriteAction } from "@/app/(app)/ai-write-action";
import { aiInsightAction, aiPasteAction } from "@/app/(app)/ai-insight-action";
import { writeBrochureAction } from "@/app/(app)/(crm)/offplan/brochure-actions";

export const maxDuration = 120;

/* Each one checks the person and what they sent. */
/* eslint-disable @typescript-eslint/no-explicit-any */
const TASKS: Record<string, (args: any[]) => Promise<unknown>> = {
  write: ([input]) => aiWriteAction(input),
  insight: ([input]) => aiInsightAction(input),
  paste: ([kind, text]) => aiPasteAction(kind, String(text ?? "")),
  brochure: ([reellyId, opts]) => writeBrochureAction(reellyId, opts),
};

/**
 * AI writing. Next.js runs server actions from one page strictly one after another, so a slow AI
 * answer would hold up every other button on the page. Requests to a route run side by side.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/ai/[task]">) {
  const { task } = await ctx.params;
  const run = Object.hasOwn(TASKS, task) ? TASKS[task] : null;
  if (!run) return NextResponse.json({ error: "Unknown request." }, { status: 404 });
  // Another website can't send JSON here with the person's cookies.
  if (!req.headers.get("content-type")?.startsWith("application/json")) return NextResponse.json({ error: "Unknown request." }, { status: 415 });
  const session = await getCurrentUser();
  if (!session || (!orgHasAccess(session.org) && !session.user.isPlatformAdmin)) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const args: unknown = await req.json().catch(() => null);
  if (!Array.isArray(args)) return NextResponse.json({ error: "Unknown request." }, { status: 400 });
  return NextResponse.json(await run(args));
}
