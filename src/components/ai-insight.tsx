"use client";

import { useState } from "react";
import type { aiInsightAction } from "@/app/(app)/ai-insight-action";
import { askAiTask } from "@/lib/ai-request";

type Props = { title: string; hint: string; button: string; input: Parameters<typeof aiInsightAction>[0]; className?: string };

/** A card that reads the page with AI when asked. Nothing runs until the button is pressed. */
export function AiInsight({ title, hint, button, input, className = "" }: Props) {
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const run = async () => {
    setError("");
    setBusy(true);
    const r = await askAiTask("insight", input);
    setBusy(false);
    if (r.text) setText(r.text);
    else setError(r.error ?? "Couldn't do that just now. Try again.");
  };
  const lines = text.split("\n");

  return (
    <section className={`card p-5 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold"><span aria-hidden className="text-violet">✦</span> {title}</h2>
          {!text && <p className="text-xs text-slate-500">{hint}</p>}
        </div>
        <button type="button" onClick={run} disabled={busy} className="rounded-full bg-violet-soft px-3 py-1.5 text-xs font-semibold text-violet hover:bg-violet hover:text-white disabled:opacity-60">
          {busy ? "Thinking…" : text ? "Refresh" : button}
        </button>
      </div>
      <div aria-live="polite">
        {error && <p className="mt-3 text-sm text-coral-dark">{error}</p>}
        {text && (
          <div className="mt-3 space-y-2 text-sm leading-relaxed text-slate-700">
            {lines.map((l, i) =>
              l.startsWith("- ") ? (
                <p key={i} className="flex gap-2"><span aria-hidden className="text-violet">•</span><span>{l.slice(2)}</span></p>
              ) : (
                <p key={i}>{l}</p>
              ),
            )}
          </div>
        )}
      </div>
    </section>
  );
}
