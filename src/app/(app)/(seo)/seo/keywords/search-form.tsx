"use client";

import { useActionState } from "react";
import { keywordResearchAction } from "../actions";

type Option = { code: number | string; label: string };

export function KeywordSearch({ q, loc, lang, project, markets, languages }: {
  q: string; loc: number; lang: string; project?: string; markets: readonly Option[]; languages: readonly Option[];
}) {
  const [state, run, pending] = useActionState(keywordResearchAction, undefined);
  return (
    <form action={run} className="card p-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block min-w-64 flex-1">
          <span className="label">Keyword or topic</span>
          <input name="q" defaultValue={q} required placeholder="apartments for sale dubai marina" className="input" />
        </label>
        <label className="block">
          <span className="label">Google market</span>
          <select name="loc" defaultValue={loc} className="input">
            {markets.map((m) => (
              <option key={m.code} value={m.code}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Language</span>
          <select name="lang" defaultValue={lang} className="input">
            {languages.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        {project && <input type="hidden" name="p" value={project} />}
        <button disabled={pending} className="btn-primary">
          {pending ? "Searching…" : "Find keywords"}
        </button>
      </div>
      <p className="mt-2 text-xs text-slate-500">About $0.03 a search. Searches you&apos;ve run before open free.</p>
      {state?.error && <p className="mt-2 text-sm text-coral-dark">{state.error}</p>}
    </form>
  );
}
