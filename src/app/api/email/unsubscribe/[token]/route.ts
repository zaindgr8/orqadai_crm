import { readUnsubscribeToken, unsubscribe } from "@/server/email/outreach/engine";

/** One-click unsubscribe (RFC 8058): Gmail and Outlook POST here from their own Unsubscribe button. */
export async function POST(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const id = readUnsubscribeToken((await params).token);
  if (!id) return new Response("Invalid link", { status: 400 });
  await unsubscribe(id);
  return new Response("Unsubscribed", { status: 200 });
}
