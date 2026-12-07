"use client";

import { useActionState } from "react";
import { signupAction } from "./actions";

export function SignupForm() {
  const [state, action, pending] = useActionState(signupAction, undefined);
  return (
    <form action={action} className="card mt-6 space-y-4 p-6">
      <div>
        <label className="label" htmlFor="company">Company name</label>
        <input id="company" name="company" required placeholder="e.g. Marina Heights Real Estate" className="input" />
      </div>
      <div>
        <label className="label" htmlFor="name">Your name</label>
        <input id="name" name="name" required autoComplete="name" className="input" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="email">Work email</label>
          <input id="email" name="email" type="email" required autoComplete="email" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="phone">Mobile / WhatsApp</label>
          <input id="phone" name="phone" type="tel" required autoComplete="tel" placeholder="050 123 4567" className="input" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="input" />
        <p className="mt-1 text-xs text-slate-500">At least 8 characters.</p>
      </div>
      {state?.error && <p className="text-sm text-coral-dark">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? "Sending request…" : "Request access"}
      </button>
      <p className="text-center text-xs text-slate-500">We review every new workspace and call you on this number to confirm your plan, usually within one working day.</p>
    </form>
  );
}
