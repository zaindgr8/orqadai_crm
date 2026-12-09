"use client";

import { useActionState, useRef } from "react";
import { saveListingAction } from "@/app/(app)/inventory-actions";
import { LISTING_STATUS_LABELS } from "@/lib/labels";
import type { Listing } from "@/server/db/schema";
import { FormAButton } from "./form-a-button";
import { AiFill } from "@/components/ai-fill";

const TYPES = ["Apartment", "Villa", "Townhouse", "Penthouse", "Studio", "Duplex", "Plot", "Office", "Retail", "Warehouse"];

export function ListingForm({
  listing,
  agents,
  projects,
  canPickAgent,
}: {
  listing: Listing | null;
  agents: { id: string; name: string }[];
  projects: { id: string; name: string }[];
  canPickAgent: boolean;
}) {
  const [state, action, pending] = useActionState(saveListingAction.bind(null, listing?.id ?? null), undefined);
  const v = listing;
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={action} className="card space-y-5 p-6">
      <FormAButton formRef={formRef} />
      <div>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <label className="label" htmlFor="title">Title</label>
          <AiFill kind="listing_title" target="title" />
        </div>
        <input id="title" name="title" required defaultValue={v?.title ?? ""} placeholder="e.g. Marina view 2-bed, high floor" className="input" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="purpose">For</label>
          <select id="purpose" name="purpose" defaultValue={v?.purpose ?? "sale"} className="input">
            <option value="sale">Sale</option>
            <option value="rent">Rent</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={v?.status ?? "draft"} className="input">
            {Object.entries(LISTING_STATUS_LABELS).map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="propertyType">Type</label>
          <input id="propertyType" name="propertyType" list="types" defaultValue={v?.propertyType ?? ""} placeholder="Apartment" className="input" />
          <datalist id="types">{TYPES.map((t) => <option key={t} value={t} />)}</datalist>
        </div>
        <div>
          <label className="label" htmlFor="area">Area / community</label>
          <input id="area" name="area" defaultValue={v?.area ?? ""} placeholder="Dubai Marina" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="building">Building</label>
          <input id="building" name="building" defaultValue={v?.building ?? ""} placeholder="Marina Gate 1" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="price">Price (AED{v?.purpose === "rent" ? " / year" : ""})</label>
          <input id="price" name="price" inputMode="numeric" defaultValue={v?.price ?? ""} placeholder="2,400,000" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="bedrooms">Bedrooms</label>
          <input id="bedrooms" name="bedrooms" inputMode="numeric" defaultValue={v?.bedrooms ?? ""} placeholder="0 for studio" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="bathrooms">Bathrooms</label>
          <input id="bathrooms" name="bathrooms" inputMode="numeric" defaultValue={v?.bathrooms ?? ""} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="sizeSqft">Size (sq ft)</label>
          <input id="sizeSqft" name="sizeSqft" inputMode="numeric" defaultValue={v?.sizeSqft ?? ""} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="permitNumber">Trakheesi permit no.</label>
          <input id="permitNumber" name="permitNumber" defaultValue={v?.permitNumber ?? ""} placeholder="Needed before going live" className="input" />
        </div>
        {canPickAgent && (
          <div>
            <label className="label" htmlFor="agentId">Listing agent</label>
            <select id="agentId" name="agentId" defaultValue={v?.agentId ?? ""} className="input">
              <option value="">No agent</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="projectId">Project</label>
          <select id="projectId" name="projectId" defaultValue={v?.projectId ?? ""} className="input">
            <option value="">Not in a project</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      </div>
      <div>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <label className="label" htmlFor="description">Description</label>
          <AiFill kind="listing_description" target="description" />
        </div>
        <textarea id="description" name="description" rows={5} defaultValue={v?.description ?? ""} placeholder="Views, floor, furnishing, parking, service charge, availability…" className="input" />
      </div>
      {state?.error && <p className="text-sm text-coral-dark">{state.error}</p>}
      <button disabled={pending} className="btn-primary h-10">{pending ? "Saving…" : listing ? "Save changes" : "Add listing"}</button>
    </form>
  );
}
