"use client";

import { useRef, useState, useTransition } from "react";
import { readFormAAction, type FormAFields } from "./form-a-action";

/** Upload a Form A, title deed or permit and the AI fills the empty fields of the listing form. */
export function FormAButton({ formRef }: { formRef: React.RefObject<HTMLFormElement | null> }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function fill(fields: FormAFields) {
    const form = formRef.current;
    if (!form) return 0;
    let n = 0;
    for (const [name, value] of Object.entries(fields)) {
      if (value === undefined) continue;
      const el = form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
      if (!el) continue;
      const v = String(value);
      if (name === "description") {
        if (el.value.includes(v)) continue;
        el.value = el.value ? `${el.value}\n${v}` : v;
      } else if (el instanceof HTMLSelectElement) {
        if ([...el.options].some((o) => o.value === v)) el.value = v; else continue;
      } else if (el.value.trim()) {
        continue; // never overwrite what the agent typed
      } else {
        el.value = v;
      }
      n++;
    }
    return n;
  }

  return (
    <div className="rounded-xl border border-dashed border-line bg-sand/60 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={pending} onClick={() => input.current?.click()} className="btn-secondary h-9">
          {pending ? "Reading…" : "✨ Fill from Form A"}
        </button>
        <p className="text-sm text-slate">Upload the Form A, title deed or Trakheesi permit (PDF or photo). AI fills the empty fields; check them before saving.</p>
      </div>
      <input
        ref={input}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setMsg(null);
          start(async () => {
            const fd = new FormData();
            fd.set("file", file);
            const r = await readFormAAction(fd);
            if ("error" in r) return setMsg({ ok: false, text: r.error });
            const n = fill(r.fields);
            setMsg({ ok: n > 0, text: n ? `Filled ${n} field${n === 1 ? "" : "s"} from the document.${r.note ? ` ${r.note}` : ""}` : "Nothing new to fill: those fields already have values." });
          });
        }}
      />
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-emerald-700" : "text-coral-dark"}`}>{msg.text}</p>}
    </div>
  );
}
