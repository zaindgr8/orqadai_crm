import { NextResponse } from "next/server";
import { listConversations } from "@/engage/lib/whatsapp/store";
import { seedDemoIfEmpty } from "@/engage/lib/whatsapp/demo";
import { sessionOpen } from "@/engage/lib/whatsapp/twilio";
import { instagramWindow } from "@/engage/lib/instagram/send";

export const dynamic = "force-dynamic";

export async function GET() {
  await seedDemoIfEmpty();
  // Read only. New messages arrive through the Twilio webhook (which also catches up anything missed) and
  // the Sync button; refreshing the inbox never calls Twilio or the AI (that once used up the Vercel plan).
  const conversations = await listConversations();
  return NextResponse.json(conversations.map((c) => ({ ...c, sessionOpen: sessionOpen(c.lastInboundAt), lateReply: c.channel === "instagram" && instagramWindow(c.lastInboundAt).humanAgent })));
}
