"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";

type Action = { title: string; details: string[] };
type Item =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string }
  | { kind: "tool"; id?: string; title: string; error: boolean; running?: boolean }
  | { kind: "confirm"; actions: Action[]; decision: "pending" | "approved" | "declined" }
  | { kind: "error"; text: string };

export type AssistantStatus = { configured: boolean; provider: string | null; model: string | null; canSetUp: boolean };
export type ChatContext = { type: "lead" | "listing" | "project"; id: string } | null;

const SUGGESTIONS = [
  "Who should I call first today?",
  "Show my overdue tasks",
  "Which leads have no follow-up in 3 days?",
  "Add a lead: Ahmed, 050 123 4567, 2-bed in JVC up to 1.2M",
];

/** One-click analyses: each runs the CRM tools and writes a short report with actions. */
const SKILLS = [
  { title: "Business health snapshot", prompt: "Give me a business health snapshot: leads, call-back speed, pipeline, site visits and commission booked vs collected for the last 30 days. End with the 3 things I should fix this week." },
  { title: "Lead distribution check", prompt: "Is lead distribution fair across my team? Compare leads, call-back rate, closes and commission per agent for the last 30 days and flag anyone overloaded or underused." },
  { title: "Follow-ups at risk", prompt: "Which leads are being neglected right now? List leads not called yet and leads with no follow-up in 3 days, hottest first, with who owns each." },
  { title: "Source ROI", prompt: "Which lead sources are actually worth it? Rank sources by conversion and commission for the last 90 days and tell me where to put more budget." },
  { title: "Booking and commission", prompt: "Show deals and commission for the last 90 days: booked, invoiced, collected, top closers, and any invoices still waiting for payment." },
  { title: "Lost deal review", prompt: "Why are we losing leads? Break down lost reasons for the last 90 days by source and agent and suggest what to change." },
];

/* ---------- tiny, safe text formatting (bold, code, links, lists) ---------- */

function inline(text: string) {
  const parts: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\((https?:\/\/[^)\s]+)\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) parts.push(<strong key={i++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) parts.push(<code key={i++} className="rounded bg-canvas px-1 font-mono text-[0.85em]">{t.slice(1, -1)}</code>);
    else {
      const label = t.slice(1, t.indexOf("]"));
      parts.push(<a key={i++} href={m[2]} target="_blank" rel="noreferrer" className="text-brand underline">{label}</a>);
    }
    last = m.index + t.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function Rich({ text }: { text: string }) {
  const blocks: React.ReactNode[] = [];
  const lines = text.replace(/\r/g, "").split("\n");
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push(<p key={blocks.length}>{para.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l)}</Fragment>)}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    blocks.push(
      <Tag key={blocks.length} className={`${list.ordered ? "list-decimal" : "list-disc"} space-y-0.5 pl-5`}>
        {list.items.map((it, i) => <li key={i}>{inline(it)}</li>)}
      </Tag>,
    );
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const num = line.match(/^\s*\d+[.)]\s+(.*)$/);
    const heading = line.match(/^#{1,4}\s+(.*)$/);
    if (bullet || num) {
      flushPara();
      const ordered = !!num;
      if (list && list.ordered !== ordered) flushList();
      if (!list) list = { ordered, items: [] };
      list.items.push((bullet ?? num)![1]);
    } else if (heading) {
      flushPara();
      flushList();
      blocks.push(<p key={blocks.length} className="font-semibold">{inline(heading[1])}</p>);
    } else if (line.trim() === "") {
      flushPara();
      flushList();
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return <div className="space-y-2 break-words">{blocks}</div>;
}

function CopyText({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* clipboard blocked */
        }
      }}
      className="text-[11px] text-slate-400 hover:text-brand"
    >
      {done ? "Copied ✓" : "Copy"}
    </button>
  );
}

/* ---------- chat ---------- */

export function AssistantChat({
  status,
  conversationId,
  onConversation,
  context = null,
  compact = false,
}: {
  status: AssistantStatus | null;
  conversationId: string | null;
  onConversation: (id: string | null, title?: string) => void;
  context?: ChatContext;
  compact?: boolean;
}) {
  const [store, setStore] = useState<{ id: string | null; items: Item[] }>({ id: null, items: [] });
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const convRef = useRef<string | null>(conversationId);
  const storeId = useRef<string | null>(null);
  storeId.current = store.id;

  const items = useMemo(() => (store.id === conversationId ? store.items : []), [store, conversationId]);
  const loading = conversationId !== null && store.id !== conversationId;
  const setItems = useCallback((fn: (x: Item[]) => Item[]) => {
    setStore((s) => ({ id: convRef.current, items: fn(s.id === convRef.current ? s.items : []) }));
  }, []);

  // Load a saved conversation when another one is picked.
  useEffect(() => {
    convRef.current = conversationId;
    if (!conversationId || storeId.current === conversationId) return;
    let cancelled = false;
    fetch(`/api/assistant/conversations/${conversationId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!cancelled) setStore({ id: conversationId, items: j?.items ?? [] });
      })
      .catch(() => {
        if (!cancelled) setStore({ id: conversationId, items: [{ kind: "error", text: "Couldn't load this chat." }] });
      });
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [items, busy]);

  const send = useCallback(
    async (body: { message?: string; confirm?: { approve: boolean } }) => {
      setBusy(true);
      try {
        const res = await fetch("/api/assistant/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...body, conversationId: convRef.current, context }),
        });
        if (!res.ok || !res.body) {
          const j = await res.json().catch(() => null);
          setItems((x) => [...x, { kind: "error", text: j?.error ?? "Couldn't reach the assistant. Try again." }]);
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line) continue;
            let ev: { type: string; [k: string]: unknown };
            try {
              ev = JSON.parse(line);
            } catch {
              continue;
            }
            if (ev.type === "conversation") {
              const id = ev.id as string;
              convRef.current = id;
              setStore((s) => ({ id, items: s.items }));
              onConversation(id, ev.title as string);
            } else if (ev.type === "text") setItems((x) => [...x, { kind: "assistant", text: ev.text as string }]);
            else if (ev.type === "tool") {
              const id = ev.id as string;
              if (ev.status === "running") setItems((x) => [...x, { kind: "tool", id, title: ev.title as string, error: false, running: true }]);
              else setItems((x) => x.map((it) => (it.kind === "tool" && it.id === id ? { ...it, running: false, error: ev.status === "error" } : it)));
            } else if (ev.type === "confirm") setItems((x) => [...x, { kind: "confirm", actions: ev.actions as Action[], decision: "pending" }]);
            else if (ev.type === "error") setItems((x) => [...x, { kind: "error", text: ev.message as string }]);
          }
        }
      } catch {
        setItems((x) => [...x, { kind: "error", text: "The connection dropped. Try again." }]);
      } finally {
        setBusy(false);
      }
    },
    [context, onConversation, setItems],
  );

  const submit = (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    setInput("");
    setItems((x) => [...x.map((it) => (it.kind === "confirm" && it.decision === "pending" ? { ...it, decision: "declined" as const } : it)), { kind: "user", text: t }]);
    void send({ message: t });
  };

  const decide = (approve: boolean) => {
    if (busy) return;
    setItems((x) => x.map((it) => (it.kind === "confirm" && it.decision === "pending" ? { ...it, decision: approve ? "approved" : "declined" } : it)));
    void send({ confirm: { approve } });
  };

  if (status && !status.configured) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="font-display text-lg font-bold">Set up your AI assistant</p>
        <p className="max-w-sm text-sm text-slate-500">
          {status.canSetUp
            ? "Add your company's Claude, ChatGPT, Gemini, Kimi, DeepSeek or any other AI key. It takes a minute."
            : "Ask your company owner to add an AI key in Settings → AI assistant."}
        </p>
        {status.canSetUp && <Link href="/settings#ai-assistant" className="btn-primary h-9 px-4 text-sm">Add an AI key</Link>}
      </div>
    );
  }

  const hasPending = items.some((it) => it.kind === "confirm" && it.decision === "pending");

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scroller} className={`min-h-0 flex-1 overflow-y-auto ${compact ? "px-4 py-4" : "px-2 py-4 md:px-6"}`}>
        {loading && <p className="text-center text-sm text-slate-400">Loading…</p>}
        {!loading && items.length === 0 && (
          <div className={`mx-auto py-6 text-center ${compact ? "max-w-md" : "max-w-2xl"}`}>
            <p className="font-display text-lg font-bold">How can I help?</p>
            <p className="mt-1 text-sm text-slate-500">Ask about your leads, tasks, listings and reports, or tell me what to do.</p>
            {!compact && (
              <div className="mt-5 grid gap-2 text-left sm:grid-cols-2">
                {SKILLS.map((k) => (
                  <button key={k.title} type="button" onClick={() => submit(k.prompt)} className="rounded-xl border border-line p-3 text-left transition hover:border-brand hover:bg-canvas">
                    <span className="block text-sm font-semibold">{k.title}</span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500">{k.prompt}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => submit(s)} className="rounded-full border border-line px-3 py-1.5 text-left text-xs text-slate-600 hover:border-brand hover:text-brand">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="mx-auto max-w-3xl space-y-3">
          {items.map((it, i) => {
            if (it.kind === "user")
              return (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-ink px-3.5 py-2 text-sm text-white">{it.text}</div>
                </div>
              );
            if (it.kind === "assistant")
              return (
                <div key={i} className="group max-w-[92%] text-sm leading-relaxed text-ink">
                  <Rich text={it.text} />
                  <div className="mt-1 opacity-60 group-hover:opacity-100">
                    <CopyText text={it.text} />
                  </div>
                </div>
              );
            if (it.kind === "tool")
              return (
                <p key={i} className={`flex items-center gap-1.5 text-xs ${it.error ? "text-coral-dark" : "text-slate-400"}`}>
                  <span aria-hidden className={`inline-block h-1.5 w-1.5 rounded-full ${it.running ? "animate-pulse bg-brand" : it.error ? "bg-coral" : "bg-mint"}`} />
                  {it.running ? `${it.title}…` : it.error ? `${it.title}: didn't work` : it.title}
                </p>
              );
            if (it.kind === "error")
              return (
                <p key={i} className="rounded-lg bg-coral-soft px-3 py-2 text-sm text-coral-dark">
                  {it.text}
                </p>
              );
            return (
              <div key={i} className="rounded-xl border border-line bg-white p-3 text-sm shadow-sm">
                <p className="eyebrow mb-2">{it.decision === "pending" ? "Please confirm" : it.decision === "approved" ? "Confirmed" : "Cancelled"}</p>
                <ul className="space-y-2">
                  {it.actions.map((a, j) => (
                    <li key={j}>
                      <p className="font-semibold">{a.title}</p>
                      <ul className="text-xs text-slate-600">
                        {a.details.map((d, k) => <li key={k}>{d}</li>)}
                      </ul>
                    </li>
                  ))}
                </ul>
                {it.decision === "pending" && (
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={busy} onClick={() => decide(true)} className="btn-primary h-8 px-3 text-xs">Confirm</button>
                    <button type="button" disabled={busy} onClick={() => decide(false)} className="btn-secondary h-8 px-3 text-xs">Cancel</button>
                  </div>
                )}
              </div>
            );
          })}
          {busy && !items.some((it) => it.kind === "tool" && it.running) && (
            <p className="flex items-center gap-1.5 text-xs text-slate-400">
              <span aria-hidden className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-brand" /> Thinking…
            </p>
          )}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(input);
        }}
        className={`border-t border-line bg-white ${compact ? "p-3" : "p-3 md:px-6"}`}
      >
        <div className="mx-auto flex max-w-3xl items-end gap-2">
          <label htmlFor={compact ? "assistant-input-panel" : "assistant-input"} className="sr-only">Message the assistant</label>
          <textarea
            id={compact ? "assistant-input-panel" : "assistant-input"}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit(input);
              }
            }}
            rows={1}
            maxLength={8000}
            placeholder={hasPending ? "Confirm above, or type something else…" : "Ask Nova or tell it what to do…"}
            className="input max-h-40 min-h-10 flex-1 resize-none py-2.5 text-sm"
          />
          <button disabled={busy || !input.trim()} className="btn-primary h-10 shrink-0 px-4 text-sm">Send</button>
        </div>
        {status?.provider && (
          <p className="mx-auto mt-1.5 max-w-3xl text-[11px] text-slate-400">
            {status.provider} · {status.model} · It can make mistakes, so check important details.
          </p>
        )}
      </form>
    </div>
  );
}
