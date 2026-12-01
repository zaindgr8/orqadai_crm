import type { Metadata } from "next";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui";
import { AssistantPage } from "./assistant-page";

export const metadata: Metadata = { title: "AI assistant" };

export default async function Assistant({ searchParams }: PageProps<"/assistant">) {
  await requireUser();
  const sp = await searchParams;
  const c = typeof sp.c === "string" && /^[0-9a-f-]{36}$/i.test(sp.c) ? sp.c : null;
  return (
    <>
      <PageHeader title="AI assistant" subtitle="Ask about your leads, listings and reports, or tell PropMate what to do" />
      <AssistantPage initialId={c} />
    </>
  );
}
