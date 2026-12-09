"use client";

import { startTransition, useActionState, useId, useState } from "react";
import { AI_PRESETS, providerOfKey } from "@/lib/ai-presets";
import { checkAiKeyAction, removeAiSettingsAction, saveAiSettingsAction } from "./ai-actions";

type Provider = "anthropic" | "openai" | "google" | "meta" | "custom";
type Option = { id: string; provider: Provider; label: string; company: string; hint: string; url: string; baseUrl?: string };
const OPTIONS: Option[] = [
  { id: "anthropic", provider: "anthropic", label: "Claude", company: "Anthropic", hint: "sk-ant-…", url: "https://console.anthropic.com/settings/keys" },
  { id: "openai", provider: "openai", label: "ChatGPT", company: "OpenAI", hint: "sk-…", url: "https://platform.openai.com/api-keys" },
  { id: "google", provider: "google", label: "Gemini", company: "Google", hint: "AIza…", url: "https://aistudio.google.com/apikey" },
  { id: "meta", provider: "meta", label: "Muse Spark", company: "Meta", hint: "Meta Model API key", url: "https://dev.meta.ai/" },
  ...AI_PRESETS.map((x) => ({ id: x.id, provider: "custom" as const, label: x.label, company: x.company, hint: "API key", url: x.keyUrl, baseUrl: x.baseUrl })),
  { id: "other", provider: "custom", label: "Other", company: "Any OpenAI-compatible key", hint: "API key", url: "" },
];

/** Which tile a saved setting belongs to. */
function optionFor(c: NonNullable<CurrentAi>) {
  if (c.provider !== "custom") return c.provider;
  return OPTIONS.find((o) => o.baseUrl && o.baseUrl === c.baseUrl)?.id ?? "other";
}
const labelOf = (c: NonNullable<CurrentAi>) => c.providerName || OPTIONS.find((o) => o.id === c.provider)?.label;

export type CurrentAi = { provider: Provider; providerName: string | null; baseUrl: string | null; model: string; keyLast4: string; autoAct?: boolean } | null;

/** scope: "me" (a personal key), "company", or "org:<id>" from the admin panel. The server checks it again. */
export function AiKeyForm({ current, scope, isOwner = false, optional = false }: { current: CurrentAi; scope: string; isOwner?: boolean; optional?: boolean }) {
  const uid = useId();
  const [provider, setProvider] = useState(current ? optionFor(current) : "anthropic");
  const [checked, check, checking] = useActionState(checkAiKeyAction, undefined);
  const [editing, setEditing] = useState(!current && !optional);
  const [saved, save, saving] = useActionState(async (prev: Awaited<ReturnType<typeof saveAiSettingsAction>>, fd: FormData) => {
    const r = await saveAiSettingsAction(prev, fd);
    if (r?.saved) setEditing(false);
    return r;
  }, undefined);
  const [key, setKey] = useState("");
  const [otherName, setOtherName] = useState(provider === "other" ? (current?.providerName ?? "") : "");
  const [otherUrl, setOtherUrl] = useState(provider === "other" ? (current?.baseUrl ?? "") : "");
  const [modelPick, setModelPick] = useState<string | null>(null);
  const [autoAct, setAutoAct] = useState(current?.autoAct ?? false);
  const opt = OPTIONS.find((o) => o.id === provider)!;
  const other = provider === "other";
  const custom = opt.provider === "custom";
  // A check only counts for the tile and address it was run on.
  const choice = other ? `other ${otherUrl.trim()}` : provider;
  // Build the form data from state, so nothing is lost when React resets the form after an action.
  const checkedHere = checked?.choice === choice;
  const data = () => {
    const f = new FormData();
    f.set("scope", scope);
    f.set("provider", opt.provider);
    f.set("choice", choice);
    if (custom) {
      f.set("providerName", other ? otherName : opt.label);
      f.set("baseUrl", other ? otherUrl : opt.baseUrl!);
    }
    f.set("key", key);
    f.set("model", modelPick ?? (checkedHere ? checked?.model : "") ?? "");
    if (autoAct) f.set("autoAct", "on");
    return f;
  };
  const models = checkedHere ? checked?.models : undefined;
  const sameAsCurrent = !!current && optionFor(current) === provider && (!other || current.baseUrl === otherUrl.trim());

  if (!current && !editing) {
    return <button type="button" onClick={() => setEditing(true)} className="btn-secondary h-9 px-3 text-sm">{scope === "me" ? "Add my own key" : "Add a key"}</button>;
  }

  if (current && !editing) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-3">
        <div className="text-sm">
          <p>
            <b>{labelOf(current)}</b> · {current.model}
          </p>
          <p className="text-xs text-slate-500">
            Key ending {current.keyLast4}{current.autoAct === undefined ? "" : current.autoAct ? " · acts without asking" : " · asks to confirm before changing anything"}
          </p>
          {saved?.saved && <p className="mt-1 text-xs font-medium text-brand-dark">Saved ✓ The assistant is ready.</p>}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setEditing(true)} className="btn-secondary h-8 px-3 text-xs">Change</button>
          <form action={removeAiSettingsAction.bind(null, scope)}>
            <button className="h-8 px-2 text-xs text-coral-dark hover:underline">Remove key</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
      <div>
        <p className="label">AI provider</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {OPTIONS.map((o) => (
            <label key={o.id} className={`cursor-pointer rounded-lg border p-3 text-sm ${provider === o.id ? "border-brand bg-mint-soft/40" : "border-line hover:border-brand"}`}>
              <input
                type="radio"
                name={`${uid}-provider`}
                value={o.id}
                checked={provider === o.id}
                onChange={() => {
                  setProvider(o.id);
                  setModelPick(null);
                }}
                className="sr-only"
                aria-label={`${o.label} (${o.company})`}
              />
              <span className="block font-semibold">{o.label}</span>
              <span className="text-xs text-slate-500">{o.company}</span>
            </label>
          ))}
        </div>
      </div>

      {other && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor={`${uid}-ai-name`}>Provider name</label>
            <input id={`${uid}-ai-name`} value={otherName} onChange={(e) => setOtherName(e.target.value)} maxLength={40} placeholder="e.g. Together AI" className="input" />
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-ai-url`}>API address (base URL)</label>
            <input
              id={`${uid}-ai-url`}
              type="url"
              value={otherUrl}
              onChange={(e) => {
                setOtherUrl(e.target.value);
                setModelPick(null);
              }}
              placeholder="https://api.example.com/v1"
              className="input font-mono"
            />
          </div>
          <p className="text-xs text-slate-500 sm:col-span-2">Works with any service that says it is &ldquo;OpenAI-compatible&rdquo;. Copy the base URL from its API documentation.</p>
        </div>
      )}

      <div>
        <label className="label" htmlFor={`${uid}-ai-key`}>{other ? "" : `${custom ? opt.label : opt.company} `}API key</label>
        <input
          id={`${uid}-ai-key`}
          name="key"
          type="password"
          value={key}
          onChange={(e) => {
            setKey(e.target.value);
            // The same model is sold by several services, so go by who issued the key.
            const owner = providerOfKey(e.target.value);
            if (owner && owner !== provider && !other) {
              setProvider(owner);
              setModelPick(null);
            }
          }}
          autoComplete="off"
          placeholder={sameAsCurrent ? `Leave empty to keep the key ending ${current!.keyLast4}` : opt.hint}
          className="input font-mono"
        />
        <p className="mt-1 text-xs text-slate-500">
          {opt.url && (
            <>
              Get one at{" "}
              <a href={opt.url} target="_blank" rel="noreferrer" className="text-brand hover:underline">{opt.url.replace(/^https:\/\//, "")}</a>.{" "}
            </>
          )}
          {scope === "me" ? "You pay" : "The key's owner pays"} {other ? "the provider" : custom ? opt.label : opt.company} directly for what the assistant uses. The key is
          stored encrypted and never shown again.
        </p>
      </div>

      <button type="button" onClick={() => startTransition(() => check(data()))} disabled={checking} className="btn-secondary h-9 px-3 text-sm">
        {checking ? "Checking…" : models ? "Check again" : "Check key and load models"}
      </button>
      {!models && (current || optional) && (
        <button type="button" onClick={() => setEditing(false)} className="ml-3 text-sm text-slate-500 hover:underline">Cancel</button>
      )}
      {checked?.error && checkedHere && <p className="text-sm text-coral-dark">{checked.error}</p>}

      {models && (
        <div className="space-y-4 rounded-lg border border-mint bg-mint-soft/30 p-3">
          <p className="text-sm font-medium text-brand-dark">{models.length ? `${custom ? "Connected" : "Key works"} ✓ · ${models.length} models available` : "This provider doesn't list its models. Type the model name from its documentation."}</p>
          <div>
            <label className="label" htmlFor={`${uid}-ai-model`}>Model</label>
            {custom ? (
              <>
                <input id={`${uid}-ai-model`} list={`${uid}-ai-models`} value={modelPick ?? checked?.model ?? ""} onChange={(e) => setModelPick(e.target.value)} placeholder="Type or pick a model" className="input" />
                <datalist id={`${uid}-ai-models`}>
                  {models.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
                <p className="mt-1 text-xs text-slate-500">Clear the box to see every model. Pick a chat model that supports tools; Save sends it one short test message.</p>
              </>
            ) : (
              <>
            <select id={`${uid}-ai-model`} name="model" value={modelPick ?? checked?.model ?? ""} onChange={(e) => setModelPick(e.target.value)} className="input">
              {models.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">The newest models are at the top. Larger models answer better; smaller ones are faster and cheaper.</p>
              </>
            )}
          </div>
          {isOwner && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="autoAct" checked={autoAct} onChange={(e) => setAutoAct(e.target.checked)} className="mt-1" />
              <span>
                Let the assistant act without asking
                <span className="block text-xs text-slate-500">Off (recommended): it shows a Confirm card before it adds, changes or assigns anything.</span>
              </span>
            </label>
          )}
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => startTransition(() => save(data()))} disabled={saving} className="btn-primary h-9 px-4 text-sm">{saving ? "Saving…" : "Save"}</button>
            {(current || optional) && (
              <button type="button" onClick={() => setEditing(false)} className="text-sm text-slate-500 hover:underline">Cancel</button>
            )}
          </div>
          {saved?.error && saved.choice === choice && <p className="text-sm text-coral-dark">{saved.error}</p>}
        </div>
      )}
    </form>
  );
}
