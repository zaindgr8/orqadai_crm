"use client";

import { useActionState, useState } from "react";
import { DEPARTMENTS, GIVEN_LEVELS, leads, LEVELS, type Level } from "@/lib/team";
import { addTeamMemberAction } from "../actions";

export function TeamForm({ owner, bosses }: { owner: boolean; bosses: { id: string; name: string; level: Level }[] }) {
  const [state, action, pending] = useActionState(addTeamMemberAction, undefined);
  const [level, setLevel] = useState<Level>("agent");
  return (
    <form action={action} className="mt-4 space-y-3 border-t border-line pt-4">
      <p className="text-sm font-medium">Add team member</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="name" required placeholder="Full name" aria-label="Full name" className="input" />
        <input name="email" type="email" required placeholder="Email" aria-label="Email" className="input" />
        <label className="text-xs text-slate-500">
          Level
          <select name="role" value={level} onChange={(e) => setLevel(e.target.value as Level)} className="input mt-1">
            {GIVEN_LEVELS.filter((l) => owner || !leads(l)).map((l) => <option key={l} value={l}>{LEVELS[l].label}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-500">
          Department
          <select name="department" defaultValue="Sales" className="input mt-1">
            {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
          </select>
        </label>
        {owner && (
          <label className="text-xs text-slate-500 sm:col-span-2">
            Reports to
            <select name="managerId" defaultValue="" className="input mt-1">
              <option value="">The owner</option>
              {bosses.map((b) => <option key={b.id} value={b.id}>{b.name} · {LEVELS[b.level].label}</option>)}
            </select>
          </label>
        )}
        <input name="brokerCardNo" placeholder="RERA broker card no. (optional)" aria-label="RERA broker card number" className="input" />
        <input name="password" type="text" required minLength={8} autoComplete="off" placeholder="Temporary password" aria-label="Temporary password" className="input" />
      </div>
      <p className="text-xs text-slate-500">{LEVELS[level].hint}.</p>
      {state?.error && <p className="text-sm text-coral-dark" role="alert">{state.error}</p>}
      {state && "ok" in state && state.ok && <p className="text-sm text-brand-dark" role="status">{state.ok}</p>}
      <button disabled={pending} className="btn-secondary">{pending ? "Adding…" : "Add member"}</button>
    </form>
  );
}
