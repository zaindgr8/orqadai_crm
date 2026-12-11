"use client";

import { useActionState } from "react";
import type { AdminFormState } from "./actions";
import { adminAddUserAction, resetPasswordAction, setSeoLimitAction } from "./actions";

export function Message({ state }: { state: AdminFormState }) {
  if (state?.error) return <p className="text-sm text-coral-dark">{state.error}</p>;
  if (state?.ok) return <p className="text-sm text-brand-dark">{state.ok}</p>;
  return null;
}

/** A strong temporary password the admin can copy to the client. */
function suggestPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function PasswordField({ name = "password" }: { name?: string }) {
  return (
    <div className="flex gap-2">
      <input name={name} required minLength={8} autoComplete="off" placeholder="Temporary password" className="input font-mono" id={`pw-${name}`} />
      <button
        type="button"
        className="btn-secondary shrink-0"
        onClick={(e) => {
          const input = (e.currentTarget.previousElementSibling as HTMLInputElement) ?? null;
          if (input) input.value = suggestPassword();
        }}
      >
        Generate
      </button>
    </div>
  );
}

export function AddUserForm({ orgId }: { orgId: string }) {
  const [state, action, pending] = useActionState(adminAddUserAction.bind(null, orgId), undefined);
  return (
    <form action={action} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
      <p className="text-sm font-semibold sm:col-span-2">Give an email access</p>
      <input name="name" required placeholder="Full name" className="input" />
      <input name="email" type="email" required placeholder="Email (their login)" className="input" />
      <select name="role" defaultValue="agent" className="input">
        <option value="agent">Agent</option>
        <option value="manager">Manager</option>
        <option value="owner">Owner</option>
      </select>
      <PasswordField />
      <div className="sm:col-span-2">
        <Message state={state} />
      </div>
      <button disabled={pending} className="btn-secondary sm:col-span-2 sm:justify-self-start">{pending ? "Adding…" : "Add user"}</button>
    </form>
  );
}

export function ResetPasswordForm({ orgId, userId }: { orgId: string; userId: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction.bind(null, orgId, userId), undefined);
  return (
    <form action={action} className="mt-2 space-y-1">
      <div className="flex gap-2">
        <input name="password" required minLength={8} autoComplete="off" placeholder="New password" className="input h-8 py-1 text-xs" />
        <button disabled={pending} className="btn-secondary h-8 shrink-0 px-3 text-xs">Set</button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function SeoLimitForm({ orgId, limit }: { orgId: string; limit: number }) {
  const [state, action, pending] = useActionState(setSeoLimitAction.bind(null, orgId), undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <label className="block">
        <span className="label">Monthly limit (US$)</span>
        <input name="limit" type="number" min={0} max={10000} defaultValue={limit} className="input h-9 w-28" />
      </label>
      <button disabled={pending} className="btn-secondary h-9 px-3 text-xs">{pending ? "Saving…" : "Save"}</button>
      {state?.error && <p className="w-full text-xs text-coral-dark">{state.error}</p>}
      {state?.ok && <p className="w-full text-xs text-brand-dark">{state.ok}</p>}
    </form>
  );
}
