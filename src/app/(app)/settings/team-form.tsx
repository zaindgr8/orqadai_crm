"use client";

import { useActionState } from "react";
import { addTeamMemberAction } from "../actions";

export function TeamForm({ canAddManager }: { canAddManager: boolean }) {
  const [state, action, pending] = useActionState(addTeamMemberAction, undefined);
  return (
    <form action={action} className="mt-4 space-y-3 border-t border-line pt-4">
      <p className="text-sm font-medium">Add team member</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="name" required placeholder="Full name" className="input" />
        <input name="email" type="email" required placeholder="Email" className="input" />
        <select name="role" defaultValue="agent" className="input">
          <option value="agent">Agent</option>
          {canAddManager && <option value="manager">Manager</option>}
        </select>
        <input name="brokerCardNo" placeholder="RERA broker card no. (optional)" className="input" />
        <input name="password" type="text" required minLength={8} autoComplete="off" placeholder="Temporary password" className="input sm:col-span-2" />
      </div>
      {state?.error && <p className="text-sm text-coral-dark">{state.error}</p>}
      {state && "ok" in state && state.ok && <p className="text-sm text-brand-dark">{state.ok}</p>}
      <button disabled={pending} className="btn-secondary">{pending ? "Adding…" : "Add member"}</button>
    </form>
  );
}
