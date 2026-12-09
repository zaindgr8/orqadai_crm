"use client";

import { useActionState, useState, useTransition } from "react";
import { saveMailboxAction, testMailboxAction } from "../actions";
import { AiFill } from "@/components/ai-fill";

type Box = { id: string; fromName: string; fromEmail: string; smtpHost: string; smtpPort: number; smtpUser: string; dailyLimit: number; signature: string };

export function MailboxForm({ mailbox }: { mailbox?: Box }) {
  const [state, action, pending] = useActionState(saveMailboxAction, undefined);
  return (
    <form action={action} className="mt-4 grid gap-3 md:grid-cols-2">
      <input type="hidden" name="id" value={mailbox?.id ?? ""} />
      <label className="block">
        <span className="label">Name people see</span>
        <input name="fromName" required defaultValue={mailbox?.fromName} placeholder="Sara at Devmate Properties" className="input" />
      </label>
      <label className="block">
        <span className="label">Sending address</span>
        <input name="fromEmail" type="email" required defaultValue={mailbox?.fromEmail} placeholder="sara@yourcompany.com" className="input" />
      </label>
      <label className="block">
        <span className="label">SMTP server</span>
        <input name="smtpHost" required defaultValue={mailbox?.smtpHost} placeholder="smtp.gmail.com" className="input" />
      </label>
      <label className="block">
        <span className="label">Port</span>
        <select name="smtpPort" defaultValue={String(mailbox?.smtpPort ?? 587)} className="input">
          <option value="587">587 (STARTTLS, most providers)</option>
          <option value="465">465 (SSL)</option>
          <option value="2525">2525</option>
        </select>
      </label>
      <label className="block">
        <span className="label">Username</span>
        <input name="smtpUser" required defaultValue={mailbox?.smtpUser} placeholder="usually the email address" autoComplete="off" className="input" />
      </label>
      <label className="block">
        <span className="label">{mailbox ? "New password (leave empty to keep)" : "Password or app password"}</span>
        <input name="password" type="password" autoComplete="new-password" className="input" />
      </label>
      <label className="block">
        <span className="label">Most emails a day</span>
        <input name="dailyLimit" type="number" min={1} max={500} defaultValue={mailbox?.dailyLimit ?? 30} className="input" />
      </label>
      <div className="relative md:col-span-2">
      <AiFill kind="email_signature" target="signature" className="!absolute right-0 top-0" />
      <label className="block">
        <span className="label">Signature (added under every email)</span>
        <textarea name="signature" rows={3} defaultValue={mailbox?.signature} placeholder={"Sara Khan\nDevmate Properties · RERA 12345\n+971 50 123 4567"} className="input" />
      </label>
      </div>
      <div className="flex items-center gap-3 md:col-span-2">
        <button disabled={pending} className="btn-primary">{pending ? "Saving…" : mailbox ? "Save changes" : "Connect mailbox"}</button>
        {state?.error && <p className="text-sm text-coral-dark">{state.error}</p>}
        {state?.ok && <p className="text-sm text-brand-dark">{state.ok}</p>}
      </div>
    </form>
  );
}

export function TestButton({ id }: { id: string }) {
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [busy, start] = useTransition();
  return (
    <span className="flex items-center gap-2">
      <button disabled={busy} onClick={() => start(async () => setMsg((await testMailboxAction(id)) ?? {}))} className="btn-secondary">
        {busy ? "Sending…" : "Send test"}
      </button>
      {msg.ok && <span className="text-sm text-brand-dark">{msg.ok}</span>}
      {msg.error && <span className="max-w-xs text-sm text-coral-dark">{msg.error}</span>}
    </span>
  );
}
