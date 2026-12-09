"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { aiWriteAction, type AiWriteInput } from "@/app/(app)/ai-write-action";

type Props = {
  kind: AiWriteInput["kind"];
  /** Name of the field to fill, in the same form. */
  target?: string;
  /** For fields React controls: what is there now, and where to put the new text. */
  value?: string;
  onText?: (text: string) => void;
  /** More for the AI to go on. */
  fields?: Record<string, string | undefined>;
  leadId?: string;
  reellyId?: number;
  className?: string;
};

type Box = HTMLInputElement | HTMLTextAreaElement;

/** Sets a field the way typing does, so React and the form both notice. */
function type(el: Box, text: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, text);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

/** "Generate with AI" for one field. It reads the rest of the form, and improves any text already there. */
export function AiFill({ kind, target, value, onText, fields, leadId, reellyId, className = "" }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [before, setBefore] = useState<string | null>(null);

  // The answer arrives seconds later, so use the form as it is then, not as it was at the click.
  const latest = useRef(onText);
  useEffect(() => { latest.current = onText; });

  const box = () => (target ? (ref.current?.closest("form")?.elements.namedItem(target) as Box | null) : null);
  const put = (text: string) => {
    const el = box();
    if (latest.current) latest.current(text);
    else if (el) type(el, text);
  };

  function run() {
    const form = target ? ref.current?.closest("form") : null;
    const seen: Record<string, string> = {};
    if (form) {
      for (const el of Array.from(form.elements)) {
        if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) continue;
        if (!el.name || el.name === target || ["hidden", "password", "file", "radio", "checkbox"].includes(el.type)) continue;
        // What the person sees: the chosen option's words, not its code.
        const v = (el instanceof HTMLSelectElement ? el.selectedOptions[0]?.text : el.value)?.trim();
        if (v && el.value) seen[el.name] = v.slice(0, 2000);
      }
    }
    for (const [k, v] of Object.entries(fields ?? {})) if (v?.trim()) seen[k] = v.slice(0, 2000);
    const current = value ?? box()?.value ?? "";
    setError(null);
    start(async () => {
      const r = await aiWriteAction({ kind, fields: seen, current: current || undefined, leadId, reellyId }).catch(() => ({ error: "That took too long. Try again.", text: undefined }));
      if (!r.text) return setError(r.error ?? "Couldn't write that. Try again.");
      setBefore(current);
      put(r.text);
    });
  }

  return (
    <span ref={ref} className={`relative inline-flex items-center gap-2 text-xs ${className}`}>
      {before !== null && !busy && (
        <button type="button" className="text-slate-500 hover:underline" onClick={() => { put(before); setBefore(null); }}>Undo</button>
      )}
      <button type="button" disabled={busy} onClick={run} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-violet-soft px-2.5 py-1 font-semibold text-violet hover:bg-violet hover:text-white disabled:opacity-60">
        <span aria-hidden>✦</span>{busy ? "Writing…" : "Generate with AI"}
      </button>
      {error && (
        <span role="alert" className="absolute right-0 top-full z-20 mt-1 w-64 rounded-lg border border-line bg-white p-2 text-left text-xs font-normal normal-case text-coral-dark shadow-lg">
          {error} <button type="button" className="underline" onClick={() => setError(null)}>Close</button>
        </span>
      )}
    </span>
  );
}
