"use client";

import { useActionState } from "react";
import { createCampaignAction } from "./actions";

export function NewCampaignForm() {
  const [state, action, pending] = useActionState(createCampaignAction, undefined);
  return (
    <form action={action} className="mt-4 grid gap-3 md:grid-cols-[1fr_2fr_auto] md:items-end">
      <label className="block">
        <span className="label">Name</span>
        <input name="name" required placeholder="Dubai Hills ready villas" className="input" />
      </label>
      <label className="block">
        <span className="label">What it offers, and to whom</span>
        <input name="brief" placeholder="Ready 4-bed villas in Dubai Hills for buyers who asked about villas this year" className="input" />
      </label>
      <button disabled={pending} className="btn-primary">{pending ? "Creating…" : "Create campaign"}</button>
      {state?.error && <p className="text-sm text-coral-dark md:col-span-3">{state.error}</p>}
    </form>
  );
}
