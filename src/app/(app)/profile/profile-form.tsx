"use client";

import { useActionState } from "react";
import { AiFill } from "@/components/ai-fill";
import type { AgentProfile } from "@/server/brand";
import { saveAgentProfileAction } from "./actions";

export function ProfileForm({ userId, name, profile, brokerCardNo }: { userId: string; name: string; profile: AgentProfile | null; brokerCardNo: string | null }) {
  const [state, action, pending] = useActionState(saveAgentProfileAction.bind(null, userId), undefined);
  const p = profile;
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block"><span className="label">Job title</span><input name="title" className="input" maxLength={80} defaultValue={p?.title ?? ""} placeholder="Off-plan specialist" /></label>
        <label className="block"><span className="label">Broker number (BRN)</span><input name="brokerCardNo" className="input" maxLength={40} defaultValue={brokerCardNo ?? ""} placeholder="e.g. 48210" /></label>
        <label className="block"><span className="label">Years of experience</span><input name="years" className="input" inputMode="numeric" defaultValue={p?.years ?? ""} placeholder="6" /></label>
        <label className="block"><span className="label">Languages</span><input name="languages" className="input" maxLength={120} defaultValue={p?.languages ?? ""} placeholder="English, Arabic, Urdu" /></label>
        <label className="block sm:col-span-2"><span className="label">Areas you know best</span><input name="areas" className="input" maxLength={160} defaultValue={p?.areas ?? ""} placeholder="Downtown, Dubai Marina, JVC" /></label>
      </div>
      <div>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <label className="label" htmlFor="bio">About you</label>
          <AiFill kind="agent_bio" target="bio" fields={{ name }} />
        </div>
        <textarea id="bio" name="bio" rows={5} maxLength={600} className="input" defaultValue={p?.bio ?? ""} placeholder="How you help clients, in a few friendly sentences." />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="btn-primary">{pending ? "Saving…" : "Save profile"}</button>
        {state && "error" in state && <p className="text-sm text-coral-dark" role="alert">{state.error}</p>}
        {state && "ok" in state && <p className="text-sm text-brand-dark" role="status">{state.ok}</p>}
      </div>
    </form>
  );
}
