"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { LogoMark } from "@/components/logo";
import { AssistantChat, type AssistantStatus, type ChatContext } from "./chat";

function contextFrom(path: string): ChatContext {
  const m = path.match(/^\/(leads|listings|projects)\/([0-9a-f-]{36})(?:\/|$)/i);
  if (!m) return null;
  return { type: m[1] === "leads" ? "lead" : m[1] === "listings" ? "listing" : "project", id: m[2] };
}

/** "Ask Nova" button on every screen, opening the assistant in a side panel. */
export function AssistantLauncher() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const context = contextFrom(path);

  const loadStatus = useCallback(async () => {
    try {
      const r = await fetch("/api/assistant/conversations", { cache: "no-store" });
      if (r.ok) setStatus(await r.json());
    } catch {
      /* try again when opened */
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (path.startsWith("/assistant")) return null;

  const label = context ? `Ask about this ${context.type}` : "Ask Nova";

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            void loadStatus();
          }}
          className="fixed z-40 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          style={{ right: "max(1rem, env(safe-area-inset-right))", bottom: "max(1rem, env(safe-area-inset-bottom))" }}
        >
          <LogoMark size={20} />
          {label}
        </button>
      )}
      {open && (
        <div role="dialog" aria-label="AI assistant" className="fixed inset-0 z-50 flex justify-end bg-ink/30 md:bg-transparent" onClick={() => setOpen(false)}>
          <div className="flex h-full w-full flex-col bg-white shadow-2xl md:w-[440px] md:border-l md:border-line" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-semibold">
                  <Icon name="sparkles" className="h-4 w-4 text-brand" /> AI assistant
                </p>
                {context && <p className="text-xs text-slate-500">Knows the {context.type} you have open</p>}
              </div>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setConversationId(null)} className="rounded-md px-2 py-1 text-xs text-slate-600 hover:bg-canvas">New chat</button>
                <Link href={conversationId ? `/assistant?c=${conversationId}` : "/assistant"} onClick={() => setOpen(false)} className="rounded-md px-2 py-1 text-xs text-slate-600 hover:bg-canvas">
                  Full screen
                </Link>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-md px-2 py-1 text-lg leading-none text-slate-500 hover:bg-canvas">×</button>
              </div>
            </div>
            <div className="min-h-0 flex-1">
              <AssistantChat status={status} conversationId={conversationId} onConversation={(id) => setConversationId(id)} context={context} compact />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
