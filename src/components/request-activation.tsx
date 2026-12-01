"use client";

import { useActionState, useState } from "react";
import { requestSupportAction } from "@/app/(app)/support-actions";

/**
 * "Request activation" for a Coming soon feature, or a general "Contact support" form.
 * The request reaches Devmate in /admin and as a notification.
 */
export function RequestActivation({ feature, requested, label = "Request activation", compact = false }: { feature: string; requested?: boolean; label?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(requestSupportAction, undefined);
  const done = requested || state?.ok;

  if (done) {
    return <p className={`font-medium text-brand-dark ${compact ? "text-xs" : "text-sm"}`}>Requested ✓ · our team will contact you</p>;
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={compact ? "text-xs font-medium text-brand hover:underline" : "btn-secondary h-9 px-3 text-sm"}>
        {label}
      </button>
    );
  }
  return (
    <form action={action} className="w-full space-y-2">
      <input type="hidden" name="feature" value={feature} />
      <textarea
        name="message"
        rows={2}
        maxLength={2000}
        required={feature === "support"}
        placeholder={feature === "support" ? "How can we help?" : "Anything we should know? e.g. your Property Finder account name (optional)"}
        className="input text-sm"
      />
      {state?.error && <p className="text-xs text-coral-dark">{state.error}</p>}
      <div className="flex gap-2">
        <button disabled={pending} className="btn-primary h-9 px-3 text-sm">{pending ? "Sending…" : feature === "support" ? "Send to support" : "Send request"}</button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-slate-500 hover:underline">Cancel</button>
      </div>
    </form>
  );
}
