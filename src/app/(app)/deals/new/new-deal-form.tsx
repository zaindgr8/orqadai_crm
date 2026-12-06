"use client";

import { useActionState, useMemo, useState } from "react";
import { createDealAction } from "../actions";
import { DEAL_TYPE_LABELS } from "@/lib/labels";

type Lead = { id: string; name: string; status: string; budgetMax: number | null; purpose: string };

export function NewDealForm({
  leads,
  agents,
  projects,
  leadId,
  today,
  currency,
}: {
  leads: Lead[];
  agents: { id: string; name: string }[];
  projects: { id: string; name: string }[];
  leadId: string;
  today: string;
  currency: string;
}) {
  const [state, action, pending] = useActionState(createDealAction, undefined);
  const initial = leads.find((l) => l.id === leadId);
  const [type, setType] = useState<keyof typeof DEAL_TYPE_LABELS>(initial?.purpose === "rent" ? "rent" : "sale");
  const [value, setValue] = useState(initial?.budgetMax ? String(initial.budgetMax) : "");
  const [rate, setRate] = useState(initial?.purpose === "rent" ? "5" : "2");
  const [agentShare, setAgentShare] = useState("50");
  const [coBroker, setCoBroker] = useState("");
  const [coShare, setCoShare] = useState("0");

  const calc = useMemo(() => {
    const v = Number(value.replace(/[,\s]/g, "")) || 0;
    const commission = Math.round((v * (Number(rate) || 0)) / 100);
    const co = coBroker ? Math.round((commission * (Number(coShare) || 0)) / 100) : 0;
    const agent = Math.round(((commission - co) * (Number(agentShare) || 0)) / 100);
    return { commission, co, agent, company: commission - co - agent };
  }, [value, rate, agentShare, coBroker, coShare]);
  const fmt = (n: number) => `${currency} ${n.toLocaleString("en-US")}`;

  return (
    <form action={action} className="grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="card space-y-6 p-6">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold">The deal</legend>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="leadId">Client (lead)</label>
            <select id="leadId" name="leadId" defaultValue={leadId} className="input">
              <option value="">No lead / walk-in</option>
              {leads.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="title">Property *</label>
            <input id="title" name="title" required placeholder="e.g. 2BR Marina Gate 1, unit 1203" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="type">Type</label>
            <select id="type" name="type" value={type} onChange={(e) => { const t = e.target.value as typeof type; setType(t); if (t === "rent") setRate("5"); }} className="input">
              {(Object.keys(DEAL_TYPE_LABELS) as (keyof typeof DEAL_TYPE_LABELS)[]).map((t) => <option key={t} value={t}>{DEAL_TYPE_LABELS[t]}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="projectId">Project (off-plan)</label>
            <select id="projectId" name="projectId" defaultValue="" className="input">
              <option value="">None</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="dealValue">{type === "rent" ? "Annual rent" : "Sale price"} ({currency}) *</label>
            <input id="dealValue" name="dealValue" required inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} placeholder="1,850,000" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="bookedAt">Booking date *</label>
            <input id="bookedAt" name="bookedAt" type="date" required defaultValue={today} className="input" />
          </div>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-3">
          <legend className="mb-3 text-sm font-semibold">Commission and splits</legend>
          <div>
            <label className="label" htmlFor="commissionPct">Commission %</label>
            <input id="commissionPct" name="commissionPct" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="agentSharePct">Agent share %</label>
            <input id="agentSharePct" name="agentSharePct" inputMode="decimal" value={agentShare} onChange={(e) => setAgentShare(e.target.value)} className="input" />
          </div>
          {agents.length > 0 ? (
            <div>
              <label className="label" htmlFor="agentId">Agent</label>
              <select id="agentId" name="agentId" defaultValue="" className="input">
                <option value="">Lead&apos;s agent</option>
                {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          ) : <div />}
          <div className="sm:col-span-2">
            <label className="label" htmlFor="coBroker">Co-broker (other agency)</label>
            <input id="coBroker" name="coBroker" value={coBroker} onChange={(e) => setCoBroker(e.target.value)} placeholder="Leave empty if none" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="coBrokerSharePct">Co-broker share %</label>
            <input id="coBrokerSharePct" name="coBrokerSharePct" inputMode="decimal" value={coShare} onChange={(e) => setCoShare(e.target.value)} disabled={!coBroker} className="input" />
          </div>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold">Paperwork</legend>
          <div>
            <label className="label" htmlFor="invoiceNo">Invoice number</label>
            <input id="invoiceNo" name="invoiceNo" placeholder="Fill in once the invoice is sent" className="input" />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="notes">Notes</label>
            <textarea id="notes" name="notes" rows={2} placeholder="Form F signed, cheque details, developer booking ref…" className="input" />
          </div>
        </fieldset>

        {state?.error && <p className="rounded-lg bg-coral-soft px-3 py-2 text-sm text-coral-dark">{state.error}</p>}
        <div className="flex justify-end">
          <button disabled={pending} className="btn-primary">{pending ? "Saving…" : "Record deal"}</button>
        </div>
      </div>

      <aside className="card h-fit space-y-3 p-5 lg:sticky lg:top-8">
        <p className="eyebrow">Commission</p>
        <p className="font-display text-3xl font-bold tabular-nums">{fmt(calc.commission)}</p>
        <dl className="space-y-2 border-t border-line pt-3 text-sm">
          <Row label="Agent" value={fmt(calc.agent)} />
          <Row label="Company" value={fmt(calc.company)} />
          {coBroker && <Row label={coBroker} value={fmt(calc.co)} />}
        </dl>
        <p className="text-xs text-slate-500">Saving marks the lead as closed and adds this to your revenue on the dashboard.</p>
      </aside>
    </form>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="truncate text-slate-500">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}
