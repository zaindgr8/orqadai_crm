"use server";

import { redirect } from "next/navigation";
import { readUnsubscribeToken, unsubscribe } from "@/server/email/outreach/engine";

export async function unsubscribeAction(token: string) {
  const id = readUnsubscribeToken(token);
  if (id) await unsubscribe(id);
  redirect(`/u/${token}?done=1`);
}
