"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { recheckKeywordAction, removeKeywordsAction, trackFromFormAction } from "../../actions";

export function AddKeywords({ project }: { project: string }) {
  const [state, run, pending] = useActionState(trackFromFormAction.bind(null, project), undefined);
  return (
    <form action={run} className="space-y-2">
      <textarea name="keywords" rows={3} required className="input" placeholder={"apartments for sale dubai marina\noff plan villas dubai\nreal estate agency dubai"} />
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="btn-primary">
          {pending ? "Adding…" : "Track keywords"}
        </button>
        <span className="text-xs text-slate-500">One per line. Each check costs about $0.02, once a week.</span>
        {state?.error && <p className="w-full text-sm text-coral-dark">{state.error}</p>}
        {state?.ok && <p className="w-full text-sm text-brand-dark">{state.ok}</p>}
      </div>
    </form>
  );
}

export function KeywordActions({ project, id }: { project: string; id: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [err, setErr] = useState<string>();
  return (
    <span className="inline-flex items-center gap-3">
      <button
        type="button"
        disabled={busy}
        title="Check the position now (about $0.02)"
        onClick={() =>
          start(async () => {
            const r = await recheckKeywordAction(id);
            setErr(r?.error);
            router.refresh();
          })
        }
        className="text-xs text-slate-500 hover:text-brand"
      >
        {busy ? "…" : "Check"}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (confirm("Stop tracking this keyword? Its history is deleted.")) start(() => removeKeywordsAction(project, [id]));
        }}
        className="text-xs text-slate-500 hover:text-coral-dark"
      >
        Remove
      </button>
      {err && <span className="text-xs text-coral-dark" title={err}>!</span>}
    </span>
  );
}
