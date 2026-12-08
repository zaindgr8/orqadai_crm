"use client";

import { useActionState } from "react";
import { addRecipientsAction } from "../../actions";

type Opt = { value: string; label: string };

/** Add CRM leads that have an email, filtered by status and source, and/or pasted addresses. */
export function AddRecipientsForm({ campaignId, statuses, sources }: { campaignId: string; statuses: Opt[]; sources: Opt[] }) {
  const [state, action, pending] = useActionState(addRecipientsAction.bind(null, campaignId), undefined);
  return (
    <form action={action} className="mt-3 grid gap-4 rounded-lg border border-line p-4 lg:grid-cols-2">
      <div className="space-y-3">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="fromLeads" defaultChecked /> Add leads from the CRM that have an email
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label">Status</span>
            <select name="status" className="input">
              <option value="">Any status</option>
              {statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Source</span>
            <select name="source" className="input">
              <option value="">Any source</option>
              {sources.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
        </div>
        <p className="text-xs text-slate-500">Anyone on your do-not-contact list, or already in this campaign, is skipped.</p>
      </div>
      <label className="block">
        <span className="label">Or paste people, one per line (Name, email)</span>
        <textarea name="pasted" rows={4} placeholder={"Sara Ahmed, sara@example.com\nomar@example.com"} className="input font-mono text-xs" />
      </label>
      <div className="flex items-center gap-3 lg:col-span-2">
        <button disabled={pending} className="btn-primary">{pending ? "Adding…" : "Add people"}</button>
        {state?.error && <p className="text-sm text-coral-dark">{state.error}</p>}
        {state?.ok && <p className="text-sm text-brand-dark">{state.ok}</p>}
      </div>
    </form>
  );
}
