"use client";

import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { aiPasteAction } from "@/app/(app)/ai-insight-action";
import type { PasteKind } from "@/lib/ai-paste";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** Sets a field the way a person would, so React and the form both notice. Returns whether it took. */
function set(el: Element | RadioNodeList | null, value: string): boolean {
  if (!el) return false;
  if (el instanceof RadioNodeList) {
    const r = Array.from(el).find((n) => n instanceof HTMLInputElement && n.value === value);
    if (!(r instanceof HTMLInputElement)) return false;
    r.click();
    return true;
  }
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return false;
  if (el instanceof HTMLSelectElement) {
    const v = value.toLowerCase();
    const o = Array.from(el.options).find((x) => x.value === value) ?? Array.from(el.options).find((x) => x.text.toLowerCase() === v);
    if (!o) return false;
    value = o.value;
  }
  const proto: Field = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  return true;
}

type Heard = { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> };
type Listener = { lang: string; continuous: boolean; start(): void; stop(): void; onresult: (e: Heard) => void; onend: () => void; onerror: () => void };
const speech = () => {
  const w = window as unknown as { SpeechRecognition?: new () => Listener; webkitSpeechRecognition?: new () => Listener };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
const never = () => () => {};

/**
 * Paste or say anything and AI fills in the form, for the person to check and save.
 * `forms` says which form each answer goes to: "task_" sends task_title to that form's "title".
 * `names` renames an answer to the field that takes it.
 */
export function AiPaste({ kind, title, placeholder, forms, names = {}, open = false }: {
  kind: PasteKind;
  title: string;
  placeholder: string;
  forms: Record<string, string>;
  names?: Record<string, string>;
  open?: boolean;
}) {
  const [text, setText] = useState("");
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [done, setDone] = useState(0);
  const [listening, setListening] = useState(false);
  const mic = useRef<Listener | null>(null);
  const canSpeak = useSyncExternalStore(never, () => Boolean(speech()), () => false);

  function talk() {
    if (listening) return mic.current?.stop();
    const S = speech();
    if (!S) return;
    const r = new S();
    r.lang = "en-GB";
    r.continuous = true;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) { const said = e.results[i][0].transcript.trim(); setText((t) => (t ? `${t} ${said}` : said)); }
    };
    r.onend = () => setListening(false);
    r.onerror = () => { setListening(false); setError("Couldn't use the microphone. Allow it in your browser, or type instead."); };
    mic.current = r;
    r.start();
    setError("");
    setListening(true);
  }

  function run() {
    mic.current?.stop();
    setError("");
    setDone(0);
    start(async () => {
      const r = await aiPasteAction(kind, text).catch(() => ({ error: "That took too long. Try again.", fields: undefined }));
      if (!r.fields) return setError(r.error ?? "Couldn't read that. Try again.");
      let n = 0;
      for (const [key, value] of Object.entries(r.fields)) {
        const prefix = Object.keys(forms).filter((p) => key.startsWith(p)).sort((a, b) => b.length - a.length)[0] ?? "";
        const form = document.getElementById(forms[prefix]);
        const name = key.slice(prefix.length);
        if (form instanceof HTMLFormElement && set(form.elements.namedItem(names[name] ?? name), value)) n++;
      }
      if (n) setDone(n);
      else setError("The AI couldn't find anything for this form in that text.");
    });
  }

  return (
    <details open={open} className="rounded-xl border border-dashed border-violet/40 bg-violet-soft/40 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-violet"><span aria-hidden>✦</span> {title}</summary>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={8000} placeholder={placeholder} aria-label={title} className="input mt-3 bg-white" />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={run} disabled={busy || text.trim().length < 3} className="rounded-full bg-violet px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Reading…" : "Fill in the form"}</button>
        {canSpeak && (
          <button type="button" onClick={talk} aria-pressed={listening} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${listening ? "border-coral bg-coral-soft text-coral-dark" : "border-line bg-white text-slate-600 hover:border-violet"}`}>
            {listening ? "Listening… tap to stop" : "Speak instead"}
          </button>
        )}
        <span aria-live="polite" className="text-xs">
          {error && <span className="text-coral-dark">{error}</span>}
          {done > 0 && !busy && <span className="text-slate-600">Filled in {done} {done === 1 ? "field" : "fields"}. Check them, then save.</span>}
        </span>
      </div>
    </details>
  );
}
