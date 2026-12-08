"use client";

import { useActionState } from "react";
import type { SeoState } from "./actions";

type Values = { name: string; domain: string; brand: string; locationCode: number; languageCode: string; competitors: string };
type Option = { code: number | string; label: string };

export function ProjectForm({ action, values, markets, languages, submit }: {
  action: (s: SeoState, fd: FormData) => Promise<SeoState>;
  values?: Partial<Values>;
  markets: readonly Option[];
  languages: readonly Option[];
  submit: string;
}) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form action={run} className="grid gap-4 md:grid-cols-2">
      <label className="block">
        <span className="label">Website</span>
        <input name="domain" defaultValue={values?.domain} required placeholder="marinaheights.ae" className="input" />
      </label>
      <label className="block">
        <span className="label">Project name</span>
        <input name="name" defaultValue={values?.name} required placeholder="Marina Heights website" className="input" />
      </label>
      <label className="block">
        <span className="label">Brand name (for AI visibility)</span>
        <input name="brand" defaultValue={values?.brand} placeholder="Marina Heights Real Estate" className="input" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">Google market</span>
          <select name="locationCode" defaultValue={values?.locationCode ?? 2784} className="input">
            {markets.map((m) => (
              <option key={m.code} value={m.code}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Language</span>
          <select name="languageCode" defaultValue={values?.languageCode ?? "en"} className="input">
            {languages.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block md:col-span-2">
        <span className="label">Competitors (optional, separate with commas)</span>
        <input name="competitors" defaultValue={values?.competitors} placeholder="rival-agency.ae, another-developer.com" className="input" />
      </label>
      <div className="flex items-center gap-3 md:col-span-2">
        <button disabled={pending} className="btn-primary">
          {pending ? "Saving…" : submit}
        </button>
        {state?.error && <p className="text-sm text-coral-dark">{state.error}</p>}
        {state?.ok && <p className="text-sm text-brand-dark">{state.ok}</p>}
      </div>
    </form>
  );
}
