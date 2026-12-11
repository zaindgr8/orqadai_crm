"use client";

import { startTransition, useActionState, useState } from "react";
import { addMonths } from "@/lib/plan-dates";
import { createCompanyAction, deletePackageAction, linkEngageAction, rejectOrgAction, saveAccessAction, savePackageAction, type AdminFormState } from "./actions";
import { Message, PasswordField } from "./forms";

export type PackageOption = { id: string; name: string; products: string[]; modules: string[]; autoListing: boolean; seats: number; months: number | null; annualPrice: number | null };
export type AccessValues = { name: string; packageId: string; products: string[]; modules: string[]; autoListing: boolean; seats: number; until: string; price: number | null; note: string };

const PRODUCTS = [
  { key: "crm", label: "CRM", hint: "Leads, deals, listings, team and reports" },
  { key: "engage", label: "Engage", hint: "WhatsApp and Instagram inbox, AI agent and AI calls" },
];
const PARTS = [
  { key: "whatsapp", label: "WhatsApp and Instagram" },
  { key: "calls", label: "AI voice calls" },
];
const flip = (list: string[], key: string) => (list.includes(key) ? list.filter((x) => x !== key) : [...list, key]);

/** Runs a form action without clearing what was typed. */
function keep(action: (fd: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => action(fd));
  };
}

function ProductFields({ v, set, locked = false }: { v: Pick<AccessValues, "products" | "modules" | "autoListing">; set: (c: Partial<AccessValues>) => void; locked?: boolean }) {
  return (
    <fieldset>
      <legend className="label">What they can use</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {PRODUCTS.map((p) => {
          const on = v.products.includes(p.key);
          return (
            <div key={p.key} className={`rounded-xl border p-4 ${on ? "border-coral/50 bg-peach/40" : "border-line"}`}>
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" name="products" value={p.key} checked={on} onChange={() => set({ products: flip(v.products, p.key) })} className="mt-1" />
                <span><span className="block font-semibold">{p.label}</span><span className="block text-sm text-slate-600">{p.hint}</span></span>
              </label>
              {p.key === "engage" && on && (
                <div className="mt-3 space-y-1.5 border-t border-line pt-3 pl-7 text-sm">
                  {locked && <p className="text-xs text-coral-dark">Engage can&apos;t be reached right now, so these stay as they are.</p>}
                  {PARTS.map((m) => (
                    <label key={m.key} className="flex items-center gap-2">
                      <input type="checkbox" name="modules" value={m.key} disabled={locked} checked={v.modules.includes(m.key)} onChange={() => set({ modules: flip(v.modules, m.key) })} /> {m.label}
                    </label>
                  ))}
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="autoListing" disabled={locked} checked={v.autoListing} onChange={() => set({ autoListing: !v.autoListing })} /> Auto listing
                  </label>
                  {locked && <><input type="hidden" name="keepParts" value="1" /><input type="hidden" name="modules" value="whatsapp" /></>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

function AccessFields({ v, set, packages, today, locked }: { v: AccessValues; set: (c: Partial<AccessValues>) => void; packages: PackageOption[]; today: string; locked?: boolean }) {
  function choose(id: string) {
    const p = packages.find((x) => x.id === id);
    set(p ? { packageId: id, products: p.products, seats: p.seats, until: p.months ? addMonths(today, p.months) : "", price: p.annualPrice, ...(p.products.includes("engage") ? { modules: p.modules, autoListing: p.autoListing } : {}) } : { packageId: "" });
  }
  return (
    <>
      {packages.length > 0 && (
        <label className="block">
          <span className="label">Package</span>
          <select name="packageId" value={v.packageId} onChange={(e) => choose(e.target.value)} className="input">
            <option value="">Custom</option>
            {packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <span className="mt-1 block text-xs text-slate-500">Choosing one fills in everything below, with access starting today. Change anything for this company.</span>
        </label>
      )}
      <ProductFields v={v} set={set} locked={locked} />
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block"><span className="label">Seats</span><input name="seats" type="number" min={1} max={5000} required value={v.seats || ""} onChange={(e) => set({ seats: Number(e.target.value) })} className="input" /></label>
        <div>
          <label className="block"><span className="label">Access until</span><input name="accessUntil" type="date" value={v.until} onChange={(e) => set({ until: e.target.value })} className="input" /></label>
          <div className="mt-1 flex flex-wrap gap-x-3 text-xs">
            {[[1, "1 month"], [6, "6 months"], [12, "1 year"]].map(([n, t]) => <button key={n} type="button" className="text-brand hover:underline" onClick={() => set({ until: addMonths(today, Number(n)) })}>{t}</button>)}
            <button type="button" className="text-brand hover:underline" onClick={() => set({ until: "" })}>No end date</button>
          </div>
        </div>
        <label className="block"><span className="label">Price per year (AED)</span><input name="annualPrice" inputMode="numeric" value={v.price ?? ""} onChange={(e) => set({ price: e.target.value === "" ? null : Number(e.target.value.replace(/\D/g, "")) })} className="input" /></label>
      </div>
      <label className="block"><span className="label">Private note</span><textarea name="adminNote" rows={2} value={v.note} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. Paid by bank transfer on 1 Dec, invoice #12" className="input" /></label>
    </>
  );
}

export function AccessForm({ orgId, start, packages, today, approving, locked }: { orgId: string; start: AccessValues; packages: PackageOption[]; today: string; approving: boolean; locked: boolean }) {
  const [state, action, pending] = useActionState(saveAccessAction.bind(null, orgId), undefined);
  const [v, setV] = useState(start);
  const set = (c: Partial<AccessValues>) => setV((x) => ({ ...x, ...c }));
  return (
    <form onSubmit={keep(action)} className="space-y-5">
      <label className="block"><span className="label">Company name</span><input name="name" required minLength={2} value={v.name} onChange={(e) => set({ name: e.target.value })} className="input" /></label>
      <AccessFields v={v} set={set} packages={packages} today={today} locked={locked} />
      <Message state={state} />
      <div className="flex flex-wrap gap-2">
        {approving && <button name="intent" value="approve" disabled={pending} className="btn-primary h-10">{pending ? "Saving…" : "Approve and switch on"}</button>}
        <button name="intent" value="save" disabled={pending} className={approving ? "btn-secondary h-10" : "btn-primary h-10"}>{pending ? "Saving…" : approving ? "Save without approving" : "Save"}</button>
      </div>
    </form>
  );
}

export function RejectForm({ orgId, company, ownerEmail }: { orgId: string; company: string; ownerEmail: string | null }) {
  const [state, action, pending] = useActionState(rejectOrgAction.bind(null, orgId), undefined);
  return (
    <form onSubmit={keep(action)} className="space-y-3">
      <label className="block">
        <span className="label">Reason (optional, {company} sees this)</span>
        <textarea name="reason" rows={2} maxLength={500} className="input" placeholder="e.g. We only work with RERA-registered brokerages." />
      </label>
      {ownerEmail && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="email" defaultChecked /> Email {ownerEmail} to let them know</label>}
      <Message state={state} />
      <button disabled={pending} className="btn-secondary h-10 text-coral-dark">{pending ? "Rejecting…" : `Reject ${company}`}</button>
    </form>
  );
}

export function NewCompanyForm({ packages, today }: { packages: PackageOption[]; today: string }) {
  const [state, action, pending] = useActionState(createCompanyAction, undefined);
  const [v, setV] = useState<AccessValues>({ name: "", packageId: "", products: ["crm"], modules: ["whatsapp", "calls"], autoListing: false, seats: 10, until: addMonths(today, 12), price: null, note: "" });
  const set = (c: Partial<AccessValues>) => setV((x) => ({ ...x, ...c }));
  return (
    <form onSubmit={keep(action)} className="card space-y-5 p-6">
      <label className="block"><span className="label">Company name</span><input name="company" required className="input" placeholder="e.g. Marina Heights Real Estate" /></label>
      <div className="grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
        <p className="font-semibold sm:col-span-2">Owner login</p>
        <label className="block"><span className="label">Owner name</span><input name="ownerName" required className="input" /></label>
        <label className="block"><span className="label">Owner email (their login)</span><input name="email" type="email" required className="input" /></label>
        <div className="sm:col-span-2">
          <p className="label">Temporary password</p>
          <PasswordField />
          <p className="mt-1 text-xs text-slate-500">Copy it before saving and share it with the owner privately.</p>
        </div>
      </div>
      <div className="space-y-5 border-t border-line pt-5">
        <p className="font-semibold">Package and access</p>
        <AccessFields v={v} set={set} packages={packages} today={today} />
      </div>
      <Message state={state} />
      <button disabled={pending} className="btn-primary h-10 w-full sm:w-auto">{pending ? "Creating…" : "Create company and switch it on"}</button>
    </form>
  );
}

export function PackageForm({ start, used = 0, onSaved }: { start?: PackageOption; used?: number; onSaved?: () => void }) {
  const save = async (s: AdminFormState, fd: FormData) => {
    const r = await savePackageAction(start?.id ?? null, s, fd);
    if (r?.ok) onSaved?.();
    return r;
  };
  const [state, action, pending] = useActionState(save, undefined);
  const [v, setV] = useState(start ?? { id: "", name: "", products: ["crm"], modules: ["whatsapp", "calls"], autoListing: false, seats: 10, months: 12 as number | null, annualPrice: null as number | null });
  const num = (s: string) => (s === "" ? null : Number(s.replace(/\D/g, "")));
  return (
    <form onSubmit={keep(action)} className="card space-y-4 p-5">
      <label className="block"><span className="label">Package name</span><input name="name" required maxLength={120} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="e.g. Growth" className="input font-semibold" /></label>
      <ProductFields v={v} set={(c) => setV((x) => ({ ...x, ...c }) as typeof x)} />
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block"><span className="label">Seats</span><input name="seats" type="number" min={1} max={5000} required value={v.seats || ""} onChange={(e) => setV({ ...v, seats: Number(e.target.value) })} className="input" /></label>
        <label className="block"><span className="label">Months</span><input name="months" type="number" min={1} max={120} value={v.months ?? ""} placeholder="No end" onChange={(e) => setV({ ...v, months: num(e.target.value) })} className="input" /></label>
        <label className="block"><span className="label">AED per year</span><input name="annualPrice" inputMode="numeric" value={v.annualPrice ?? ""} onChange={(e) => setV({ ...v, annualPrice: num(e.target.value) })} className="input" /></label>
      </div>
      <Message state={state} />
      <div className="flex items-center gap-3">
        <button disabled={pending} className="btn-primary">{pending ? "Saving…" : start ? "Save" : "Add package"}</button>
        {start && <span className="text-xs text-slate-500">{used ? `${used} ${used === 1 ? "company" : "companies"}` : "No companies yet"}</span>}
        {start && (
          <button
            type="button"
            className="ml-auto text-sm text-slate-500 hover:text-coral-dark"
            onClick={() => { if (window.confirm(`Delete the package "${start.name}"? Companies on it keep the access they have.`)) startTransition(() => deletePackageAction(start.id)); }}
          >
            Delete
          </button>
        )}
      </div>
    </form>
  );
}

/** The blank "new package" card; starts again after each save. */
export function NewPackage() {
  const [n, setN] = useState(0);
  return <PackageForm key={n} onSaved={() => setN((x) => x + 1)} />;
}

export function LinkEngageForm({ workspaceId, companies }: { workspaceId: string; companies: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(linkEngageAction.bind(null, workspaceId), undefined);
  return (
    <form onSubmit={keep(action)} className="flex flex-wrap items-center gap-2">
      <select name="orgId" required defaultValue="" aria-label="Company" className="input h-8 w-44 py-1 text-xs">
        <option value="" disabled>Belongs to…</option>
        {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <button disabled={pending} className="btn-secondary h-8 px-3 text-xs">Link</button>
      <Message state={state} />
    </form>
  );
}
