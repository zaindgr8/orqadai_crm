"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { EmailStep } from "@/server/db/schema";
import { deleteCampaignAction, pauseCampaignAction, saveCampaignAction, startCampaignAction, writeWithAiAction } from "../../actions";
import { AiFill } from "@/components/ai-fill";

type Campaign = {
  id: string; name: string; brief: string; mailboxId: string; steps: EmailStep[]; status: string;
  sendStartHour: number; sendEndHour: number; weekdaysOnly: boolean; autopilot: boolean;
};

const blank = (i: number): EmailStep => ({ subject: "", body: "", delayDays: i === 0 ? 0 : 3 });

export function CampaignEditor({ campaign, mailboxes, tags, canEdit }: { campaign: Campaign; mailboxes: { id: string; label: string }[]; tags: string[]; canEdit: boolean }) {
  const router = useRouter();
  const [c, setC] = useState(campaign);
  const [steps, setSteps] = useState<EmailStep[]>(campaign.steps.length ? campaign.steps : [blank(0)]);
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [busy, start] = useTransition();
  const [aiCount, setAiCount] = useState(3);
  // Status changes on the server (Start, Pause); it isn't something you edit here.
  const editable = (x: Campaign) => ({ ...x, status: undefined });
  const dirty = JSON.stringify({ ...editable(c), steps }) !== JSON.stringify({ ...editable(campaign), steps: campaign.steps.length ? campaign.steps : [blank(0)] });
  const running = campaign.status === "active";

  const patch = (i: number, p: Partial<EmailStep>) => setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const save = () =>
    new Promise<boolean>((resolve) =>
      start(async () => {
        const r = await saveCampaignAction(c.id, { ...c, steps });
        setMsg(r ?? {});
        if (!r?.error) router.refresh();
        resolve(!r?.error);
      }),
    );

  const writeAi = () =>
    start(async () => {
      setMsg({});
      const r = await writeWithAiAction(c.brief, aiCount);
      if (r.error) setMsg({ error: r.error });
      else if (r.steps) { setSteps(r.steps); setMsg({ ok: "Written. Read them through, change what you like, then Save." }); }
    });

  const launch = () =>
    start(async () => {
      if (dirty) {
        const r = await saveCampaignAction(c.id, { ...c, steps });
        if (r?.error) return setMsg(r);
      }
      const r = await startCampaignAction(c.id);
      setMsg(r ?? {});
      router.refresh();
    });

  return (
    <section className="card p-5">
      <div className="grid gap-4 lg:grid-cols-3">
        <label className="block">
          <span className="label">Name</span>
          <input value={c.name} disabled={!canEdit} onChange={(e) => setC({ ...c, name: e.target.value })} className="input" />
        </label>
        <label className="block lg:col-span-2">
          <span className="label">Send from</span>
          <select value={c.mailboxId} disabled={!canEdit} onChange={(e) => setC({ ...c, mailboxId: e.target.value })} className="input">
            <option value="">Choose a mailbox…</option>
            {mailboxes.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          {!mailboxes.length && <span className="mt-1 block text-xs text-slate-500"><a href="/email/mailboxes" className="underline">Connect a mailbox</a> first.</span>}
        </label>
        <div className="lg:col-span-3">
        {canEdit && <AiFill kind="campaign_brief" value={c.brief} onText={(t) => setC((x) => ({ ...x, brief: t }))} fields={{ "Campaign name": c.name }} className="float-right mb-1 ml-3" />}
        <label className="block">
          <span className="label">Brief: what you offer, to whom, and why now (the AI writes from this)</span>
          <textarea value={c.brief} disabled={!canEdit} rows={2} onChange={(e) => setC({ ...c, brief: e.target.value })} className="input" placeholder="Ready 3 and 4-bed villas in Dubai Hills, handover this quarter, for people who enquired about villas. Offer a private viewing this week." />
        </label>
        </div>
      </div>

      {canEdit && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={writeAi} disabled={busy} className="btn-secondary">✦ Generate all emails with AI</button>
          <select value={aiCount} onChange={(e) => setAiCount(Number(e.target.value))} className="input h-9 w-auto py-0 text-sm" aria-label="How many emails">
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} email{n > 1 ? "s" : ""}</option>)}
          </select>
          <span className="text-xs text-slate-500">Uses your AI provider from Settings. It replaces the emails below.</span>
        </div>
      )}

      <div className="mt-5 space-y-4">
        {steps.map((s, i) => (
          <div key={i} className="rounded-lg border border-line p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">Email {i + 1}</p>
              <div className="flex items-center gap-2 text-sm">
                {i === 0 ? (
                  <span className="text-slate-500">Sent first</span>
                ) : (
                  <label className="flex items-center gap-1 text-slate-600">
                    Sent
                    <input type="number" min={1} max={30} value={s.delayDays} disabled={!canEdit} onChange={(e) => patch(i, { delayDays: Number(e.target.value) })} className="input h-8 w-16 py-0" />
                    days after email {i}, if no reply
                  </label>
                )}
                {canEdit && steps.length > 1 && (
                  <button type="button" onClick={() => setSteps(steps.filter((_, j) => j !== i))} className="text-xs text-slate-500 hover:text-coral-dark">Remove</button>
                )}
              </div>
            </div>
            <input value={s.subject} disabled={!canEdit} onChange={(e) => patch(i, { subject: e.target.value })} placeholder="Subject" className="input mb-2" />
            <textarea value={s.body} disabled={!canEdit} rows={7} onChange={(e) => patch(i, { body: e.target.value })} placeholder={"Hi {{firstName}},\n\n…\n\n{{senderName}}"} className="input" />
            {canEdit && <AiFill kind="campaign_email" value={s.body} onText={(t) => patch(i, { body: t })} fields={{ Brief: c.brief, Subject: s.subject, Email: `${i + 1} of ${steps.length}`, "Merge tags": tags.map((t) => `{{${t}}}`).join(" ") }} className="mt-2" />}
          </div>
        ))}
        {canEdit && steps.length < 5 && (
          <button type="button" onClick={() => setSteps([...steps, blank(steps.length)])} className="btn-secondary">+ Add a follow-up</button>
        )}
        <p className="text-xs text-slate-500">
          Merge tags: {tags.map((t) => `{{${t}}}`).join(" ")}. An email with a tag that has no value for someone is held back, never sent.
          An unsubscribe line is added at the bottom of every email.
        </p>
      </div>

      <div className="mt-5 grid gap-4 border-t border-line pt-4 md:grid-cols-3">
        <div>
          <p className="label">Send window (Dubai time)</p>
          <div className="flex items-center gap-2 text-sm">
            <input type="number" min={0} max={23} value={c.sendStartHour} disabled={!canEdit} onChange={(e) => setC({ ...c, sendStartHour: Number(e.target.value) })} className="input h-9 w-16 py-0" />
            to
            <input type="number" min={1} max={24} value={c.sendEndHour} disabled={!canEdit} onChange={(e) => setC({ ...c, sendEndHour: Number(e.target.value) })} className="input h-9 w-16 py-0" />
            :00
          </div>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={c.weekdaysOnly} disabled={!canEdit} onChange={(e) => setC({ ...c, weekdaysOnly: e.target.checked })} className="mt-1" />
          <span>Monday to Friday only<br /><span className="text-xs text-slate-500">Nothing goes out on Saturday or Sunday.</span></span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={c.autopilot} disabled={!canEdit} onChange={(e) => setC({ ...c, autopilot: e.target.checked })} className="mt-1" />
          <span>Autopilot<br /><span className="text-xs text-slate-500">Send without asking. Off: every email waits in &quot;Waiting for you&quot;.</span></span>
        </label>
      </div>

      {canEdit && (
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <button type="button" onClick={save} disabled={busy || !dirty} className="btn-secondary">{busy ? "Working…" : dirty ? "Save" : "Saved"}</button>
          {campaign.status === "draft" || campaign.status === "paused" ? (
            campaign.status === "draft" ? (
              <button type="button" onClick={launch} disabled={busy} className="btn-primary">Start campaign</button>
            ) : (
              <button type="button" onClick={() => start(async () => { await pauseCampaignAction(c.id, false); router.refresh(); })} disabled={busy} className="btn-primary">Resume</button>
            )
          ) : null}
          {running && <button type="button" onClick={() => start(async () => { await pauseCampaignAction(c.id, true); router.refresh(); })} disabled={busy} className="btn-secondary">Pause</button>}
          {!running && (
            <button
              type="button"
              onClick={() => { if (confirm("Delete this campaign and everything in it?")) start(() => deleteCampaignAction(c.id)); }}
              disabled={busy}
              className="ml-auto text-sm text-slate-500 hover:text-coral-dark"
            >
              Delete campaign
            </button>
          )}
          {msg.error && <p className="w-full text-sm text-coral-dark">{msg.error}</p>}
          {msg.ok && <p className="w-full text-sm text-brand-dark">{msg.ok}</p>}
        </div>
      )}
    </section>
  );
}
