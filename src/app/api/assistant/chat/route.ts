import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUser, orgHasAccess } from "@/server/auth";
import { runAssistant } from "@/server/ai/agent";

export const maxDuration = 60;

const Body = z.object({
  conversationId: z.uuid().nullish(),
  message: z.string().trim().min(1).max(8000).nullish(),
  confirm: z.object({ approve: z.boolean() }).nullish(),
  context: z.object({ type: z.enum(["lead", "listing", "project"]), id: z.uuid() }).nullish(),
});

/** In-app AI assistant. Streams newline-delimited JSON events (see AssistantEvent). */
export async function POST(req: NextRequest) {
  const session = await getCurrentUser();
  if (!session || (!orgHasAccess(session.org) && !session.user.isPlatformAdmin)) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || (!parsed.data.message && !parsed.data.confirm)) return NextResponse.json({ error: "Type a message first." }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const ev of runAssistant(session, parsed.data)) controller.enqueue(encoder.encode(`${JSON.stringify(ev)}\n`));
      } catch (e) {
        console.error("assistant stream failed", e);
        controller.enqueue(encoder.encode(`${JSON.stringify({ type: "error", message: "Something went wrong. Try again." })}\n`));
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
