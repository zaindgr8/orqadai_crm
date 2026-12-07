"use client";

import { useActionState, useState } from "react";
import { saveRotationAction } from "./rotation-actions";

export type RotationValues = {
  enabled: boolean;
  minutes: number;
  mode: "circulate" | "escalate" | "pool";
  maxHops: number;
  fallback: "escalate" | "pool" | "stay";
  escalateToId: string | null;
  workHoursOnly: boolean;
  workStart: number;
  workEnd: number;
  staleDays: number | null;
  staleAction: "remind" | "pool";
};

const HOURS = Array.from({ length: 25 }, (_, h) => h);
const hourLabel = (h: number) => (h === 0 || h === 24 ? "12 am" : h === 12 ? "12 pm" : h < 12 ? `${h} am` : `${h - 12} pm`);

export function RotationForm({ current, people, canEdit }: { current: RotationValues; people: { id: string; name: string; role: string }[]; canEdit: boolean }) {
  const [state, action, pending] = useActionState(saveRotationAction, undefined);
  const [mode, setMode] = useState(current.mode);
  const [fallback, setFallback] = useState(current.fallback);
  const [stale, setStale] = useState(current.staleDays != null);
  const needsPerson = mode === "escalate" || (mode === "circulate" && fallback === "escalate");

  return (
    <form action={action}>
      <fieldset disabled={!canEdit || pending} className="space-y-4">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="enabled" defaultChecked={current.enabled} className="h-4 w-4 accent-[var(--color-brand)]" />
          Move leads nobody calls in time
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">Time limit to first contact</span>
            <select name="minutes" defaultValue={String(current.minutes)} className="input">
              {[5, 10, 15, 20, 30, 45, 60, 120, 240].map((m) => (
                <option key={m} value={m}>{m < 60 ? `${m} minutes` : `${m / 60} hour${m > 60 ? "s" : ""}`}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Then</span>
            <select name="mode" value={mode} onChange={(e) => setMode(e.target.value as RotationValues["mode"])} className="input">
              <option value="circulate">Pass it to the next agent</option>
              <option value="escalate">Send it to a manager</option>
              <option value="pool">Put it in the lead pool</option>
            </select>
          </label>
          {mode === "circulate" && (
            <>
              <label className="block">
                <span className="label">Try up to</span>
                <select name="maxHops" defaultValue={String(current.maxHops)} className="input">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>{n} more agent{n > 1 ? "s" : ""}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label">If nobody calls</span>
                <select name="fallback" value={fallback} onChange={(e) => setFallback(e.target.value as RotationValues["fallback"])} className="input">
                  <option value="pool">Put it in the lead pool</option>
                  <option value="escalate">Send it to a manager</option>
                  <option value="stay">Leave it with the last agent</option>
                </select>
              </label>
            </>
          )}
          {needsPerson && (
            <label className="block sm:col-span-2">
              <span className="label">Escalate to</span>
              <select name="escalateToId" defaultValue={current.escalateToId ?? ""} className="input">
                <option value="">First manager (or the owner)</option>
                {people.filter((p) => p.role !== "agent").concat(people.filter((p) => p.role === "agent")).map((p) => (
                  <option key={p.id} value={p.id}>{p.name} · {p.role}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="rounded-xl bg-canvas p-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="workHoursOnly" defaultChecked={current.workHoursOnly} className="h-4 w-4 accent-[var(--color-brand)]" />
            Count working hours only (Dubai time)
          </label>
          <div className="mt-2 flex items-center gap-2 text-sm">
            <select name="workStart" defaultValue={String(current.workStart)} className="input w-auto">
              {HOURS.slice(0, 24).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </select>
            <span className="text-slate-500">to</span>
            <select name="workEnd" defaultValue={String(current.workEnd)} className="input w-auto">
              {HOURS.slice(1).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </select>
          </div>
          <p className="mt-1 text-xs text-slate-500">A lead arriving at 11 pm is first due at opening time, so nobody loses a lead overnight.</p>
        </div>

        <div className="border-t border-line pt-4">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={stale} onChange={(e) => setStale(e.target.checked)} className="h-4 w-4 accent-[var(--color-brand)]" />
            Bring back old leads
          </label>
          {stale && (
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">No activity for</span>
                <select name="staleDays" defaultValue={String(current.staleDays ?? 14)} className="input">
                  {[7, 14, 21, 30, 45, 60, 90].map((d) => <option key={d} value={d}>{d} days</option>)}
                </select>
              </label>
              <label className="block">
                <span className="label">Then</span>
                <select name="staleAction" defaultValue={current.staleAction} className="input">
                  <option value="remind">Give the agent a re-engage task</option>
                  <option value="pool">Put it in the lead pool</option>
                </select>
              </label>
            </div>
          )}
          {!stale && <input type="hidden" name="staleDays" value="" />}
        </div>

        {state?.error && <p className="text-sm text-coral-dark">{state.error}</p>}
        {state?.ok && <p className="text-sm text-brand-dark">{state.ok}</p>}
        {canEdit ? <button className="btn-primary">{pending ? "Saving…" : "Save rotation"}</button> : <p className="text-xs text-slate-500">Only managers can change these settings.</p>}
      </fieldset>
    </form>
  );
}
