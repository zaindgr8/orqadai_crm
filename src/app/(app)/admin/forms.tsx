"use client";

import { useActionState } from "react";
import type { AdminFormState } from "./actions";
import { adminAddUserAction, createCompanyAction, resetPasswordAction, setSeoLimitAction, updateOrgPlanAction } from "./actions";

function Message({ state }: { state: AdminFormState }) {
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

function PasswordField({ name = "password" }: { name?: string }) {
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

export function NewCompanyForm({ defaultUntil }: { defaultUntil: string }) {
  const [state, action, pending] = useActionState(createCompanyAction, undefined);
  return (
    <form action={action} className="card space-y-5 p-6">
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Company</legend>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="company">Company name</label>
          <input id="company" name="company" required className="input" placeholder="e.g. Marina Heights Real Estate" />
        </div>
      </fieldset>
      <fieldset className="grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Owner login</legend>
        <div>
          <label className="label" htmlFor="ownerName">Owner name</label>
          <input id="ownerName" name="ownerName" required className="input" />
        </div>
        <div>
          <label className="label" htmlFor="email">Owner email (their login)</label>
          <input id="email" name="email" type="email" required className="input" />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Temporary password</label>
          <PasswordField />
          <p className="mt-1 text-xs text-slate-500">Copy it before saving and share it with the owner privately.</p>
        </div>
      </fieldset>
      <PlanFields seats={10} until={defaultUntil} price={null} note="" />
      <Message state={state} />
      <button disabled={pending} className="btn-primary h-10 w-full sm:w-auto">{pending ? "Creating…" : "Create company and switch it on"}</button>
    </form>
  );
}

function PlanFields({ seats, until, price, note }: { seats: number; until: string; price: number | null; note: string }) {
  return (
    <fieldset className="grid gap-4 border-t border-line pt-5 sm:grid-cols-3">
      <legend className="mb-2 font-semibold">Plan</legend>
      <div>
        <label className="label" htmlFor="seats">Users (seats)</label>
        <input id="seats" name="seats" type="number" min={1} defaultValue={seats} required className="input" />
      </div>
      <div>
        <label className="label" htmlFor="accessUntil">Access until</label>
        <input id="accessUntil" name="accessUntil" type="date" defaultValue={until} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="annualPrice">Price per year (AED)</label>
        <input id="annualPrice" name="annualPrice" inputMode="numeric" defaultValue={price ?? ""} placeholder="e.g. 10,000" className="input" />
      </div>
      <div className="sm:col-span-3">
        <label className="label" htmlFor="adminNote">Private note</label>
        <textarea id="adminNote" name="adminNote" rows={2} defaultValue={note} placeholder="e.g. Paid by bank transfer on 1 Dec, invoice #12" className="input" />
      </div>
    </fieldset>
  );
}

export function PlanForm({ orgId, name, seats, until, price, note }: { orgId: string; name: string; seats: number; until: string; price: number | null; note: string }) {
  const [state, action, pending] = useActionState(updateOrgPlanAction.bind(null, orgId), undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="name">Company name</label>
        <input id="name" name="name" defaultValue={name} required className="input" />
      </div>
      <PlanFields seats={seats} until={until} price={price} note={note} />
      <Message state={state} />
      <button disabled={pending} className="btn-primary">{pending ? "Saving…" : "Save plan"}</button>
    </form>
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
