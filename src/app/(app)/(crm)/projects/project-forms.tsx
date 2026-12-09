"use client";

import { useActionState, useRef } from "react";
import { addUnitAction, saveProjectAction } from "@/app/(app)/inventory-actions";
import { PROJECT_STATUS_LABELS } from "@/lib/labels";
import type { Project } from "@/server/db/schema";
import { AiFill } from "@/components/ai-fill";

export function ProjectForm({ project }: { project: Project | null }) {
  const [state, action, pending] = useActionState(saveProjectAction.bind(null, project?.id ?? null), undefined);
  const p = project;
  return (
    <form action={action} className="card space-y-5 p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="name">Project name</label>
          <input id="name" name="name" required defaultValue={p?.name ?? ""} placeholder="e.g. Creek Vista Heights" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="developer">Developer</label>
          <input id="developer" name="developer" defaultValue={p?.developer ?? ""} placeholder="e.g. Emaar" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="area">Area</label>
          <input id="area" name="area" defaultValue={p?.area ?? ""} placeholder="Dubai Creek Harbour" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="status">Stage</label>
          <select id="status" name="status" defaultValue={p?.status ?? "off_plan"} className="input">
            {Object.entries(PROJECT_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="handover">Handover</label>
          <input id="handover" name="handover" defaultValue={p?.handover ?? ""} placeholder="Q4 2027" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="startingPrice">Starting price (AED)</label>
          <input id="startingPrice" name="startingPrice" inputMode="numeric" defaultValue={p?.startingPrice ?? ""} placeholder="1,250,000" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="paymentPlan">Payment plan</label>
          <input id="paymentPlan" name="paymentPlan" defaultValue={p?.paymentPlan ?? ""} placeholder="60/40" className="input" />
        </div>
      </div>
      <div>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <label className="label" htmlFor="description">Notes for agents</label>
          <AiFill kind="project_notes" target="description" />
        </div>
        <textarea id="description" name="description" rows={4} defaultValue={p?.description ?? ""} placeholder="Amenities, selling points, commission, brochure link…" className="input" />
      </div>
      {state?.error && <p className="text-sm text-coral-dark">{state.error}</p>}
      <button disabled={pending} className="btn-primary h-10">{pending ? "Saving…" : project ? "Save changes" : "Add project"}</button>
    </form>
  );
}

export function AddUnitForm({ projectId }: { projectId: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(async (prev: { error?: string } | undefined, fd: FormData) => {
    const r = await addUnitAction(projectId, prev, fd);
    if (!r?.error) ref.current?.reset();
    return r;
  }, undefined);
  return (
    <form ref={ref} action={action} className="grid grid-cols-2 gap-2 border-t border-line pt-4 sm:grid-cols-6">
      <input name="unitNo" required placeholder="Unit no." className="input" />
      <input name="unitType" placeholder="Type" className="input" />
      <input name="bedrooms" inputMode="numeric" placeholder="Beds" className="input" />
      <input name="sizeSqft" inputMode="numeric" placeholder="Sq ft" className="input" />
      <input name="price" inputMode="numeric" placeholder="Price AED" className="input" />
      <button disabled={pending} className="btn-secondary">{pending ? "Adding…" : "Add unit"}</button>
      {state?.error && <p className="col-span-full text-sm text-coral-dark">{state.error}</p>}
    </form>
  );
}
