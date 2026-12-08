"use client";

import { useActionState } from "react";
import { addSuppressionAction } from "../actions";

export function AddSuppressionForm() {
  const [state, action, pending] = useActionState(addSuppressionAction, undefined);
  return (
    <form action={action} className="card flex flex-wrap items-end gap-3 p-5">
      <label className="block min-w-64 flex-1">
        <span className="label">Addresses or domains (separate with spaces or commas)</span>
        <input name="entries" placeholder="someone@example.com, competitor.com" className="input" />
      </label>
      <button disabled={pending} className="btn-primary">{pending ? "Adding…" : "Add"}</button>
      {state?.error && <p className="w-full text-sm text-coral-dark">{state.error}</p>}
      {state?.ok && <p className="w-full text-sm text-brand-dark">{state.ok}</p>}
    </form>
  );
}
