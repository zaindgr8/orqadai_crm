"use client";

import { useState, useTransition } from "react";
import { approveEmailAction, skipEmailAction } from "../actions";
import { AiFill } from "@/components/ai-fill";

/** One email waiting for a person's OK: read it, change it if needed, approve or skip. */
export function ReviewItem(p: { id: string; to: string; campaign: string; step: number; subject: string; body: string; canEdit: boolean }) {
  const [subject, setSubject] = useState(p.subject);
  const [body, setBody] = useState(p.body);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const edited = subject !== p.subject || body !== p.body;

  return (
    <article className="card p-5">
      <p className="text-xs text-slate-500">
        To <span className="font-medium text-slate-700">{p.to}</span> · {p.campaign} · email {p.step}
      </p>
      {editing ? (
        <div className="mt-3 space-y-2">
          <input value={subject} onChange={(e) => setSubject(e.target.value)} className="input" />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={8} className="input" />
          <AiFill kind="email_body" value={body} onText={setBody} fields={{ Subject: subject, Campaign: p.campaign }} />
        </div>
      ) : (
        <>
          <h3 className="mt-2 font-semibold">{subject}</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{body}</p>
        </>
      )}
      {p.canEdit && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            disabled={busy}
            onClick={() => start(async () => { const r = await approveEmailAction(p.id, edited ? { subject, body } : undefined); if (r?.error) setError(r.error); })}
            className="btn-primary"
          >
            {busy ? "Working…" : edited ? "Save and approve" : "Approve"}
          </button>
          <button disabled={busy} onClick={() => setEditing(!editing)} className="btn-secondary">{editing ? "Done editing" : "Edit"}</button>
          <button disabled={busy} onClick={() => start(() => skipEmailAction(p.id))} className="ml-auto text-sm text-slate-500 hover:text-coral-dark">
            Skip and stop this person
          </button>
          {error && <p className="w-full text-sm text-coral-dark">{error}</p>}
        </div>
      )}
    </article>
  );
}
