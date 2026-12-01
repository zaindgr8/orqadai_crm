"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AssistantChat, type AssistantStatus } from "@/components/assistant/chat";

type Conversation = { id: string; title: string; updatedAt: string };

export function AssistantPage({ initialId }: { initialId: string | null }) {
  const router = useRouter();
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [list, setList] = useState<Conversation[]>([]);
  const [current, setCurrent] = useState<string | null>(initialId);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/assistant/conversations", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setStatus(j);
      setList(j.conversations ?? []);
    } catch {
      /* offline */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/assistant/conversations", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (cancelled || !j) return;
        setStatus(j);
        setList(j.conversations ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const pick = (id: string | null) => {
    setCurrent(id);
    router.replace(id ? `/assistant?c=${id}` : "/assistant", { scroll: false });
  };

  const remove = async (id: string) => {
    await fetch(`/api/assistant/conversations/${id}`, { method: "DELETE" }).catch(() => undefined);
    if (current === id) pick(null);
    void load();
  };

  return (
    <div className="card flex h-[calc(100dvh-9rem)] min-h-[480px] overflow-hidden md:h-[calc(100dvh-10rem)]">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-line md:flex">
        <div className="p-3">
          <button type="button" onClick={() => pick(null)} className="btn-primary h-9 w-full text-sm">+ New chat</button>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {list.map((c) => (
            <li key={c.id} className="group flex items-center">
              <button
                type="button"
                onClick={() => pick(c.id)}
                className={`min-w-0 flex-1 truncate rounded-md px-2.5 py-2 text-left text-sm ${current === c.id ? "bg-canvas font-medium" : "text-slate-600 hover:bg-canvas/60"}`}
              >
                {c.title}
              </button>
              <button type="button" onClick={() => remove(c.id)} aria-label={`Delete ${c.title}`} className="px-1.5 text-xs text-slate-400 opacity-0 hover:text-coral-dark group-hover:opacity-100 focus:opacity-100">
                ×
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="px-2.5 py-2 text-xs text-slate-400">Your chats will appear here.</li>}
        </ul>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between border-b border-line px-3 py-2 md:hidden">
          <select value={current ?? ""} onChange={(e) => pick(e.target.value || null)} className="input h-9 max-w-[70%] text-sm" aria-label="Your chats">
            <option value="">New chat</option>
            {list.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
          <button type="button" onClick={() => pick(null)} className="btn-secondary h-9 px-3 text-xs">New</button>
        </div>
        <AssistantChat
          status={status}
          conversationId={current}
          onConversation={(id, title) => {
            setCurrent(id);
            if (id) {
              router.replace(`/assistant?c=${id}`, { scroll: false });
              setList((l) => (l.some((c) => c.id === id) ? l : [{ id, title: title ?? "New chat", updatedAt: new Date().toISOString() }, ...l]));
            }
          }}
        />
      </div>
    </div>
  );
}
