export const CAMPAIGN_STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-slate-100 text-slate-600" },
  active: { label: "Sending", cls: "bg-emerald-50 text-emerald-700" },
  paused: { label: "Paused", cls: "bg-amber-50 text-amber-700" },
  done: { label: "Done", cls: "bg-slate-100 text-slate-600" },
};

export const RECIPIENT_STATUS: Record<string, { label: string; cls: string }> = {
  active: { label: "In sequence", cls: "bg-sky-50 text-sky-700" },
  replied: { label: "Replied", cls: "bg-emerald-50 text-emerald-700" },
  bounced: { label: "Bounced", cls: "bg-rose-50 text-rose-700" },
  unsubscribed: { label: "Unsubscribed", cls: "bg-slate-100 text-slate-600" },
  finished: { label: "Finished", cls: "bg-slate-100 text-slate-600" },
  stopped: { label: "Stopped", cls: "bg-amber-50 text-amber-700" },
};

export const OUTBOX_STATUS: Record<string, { label: string; cls: string }> = {
  pending_review: { label: "Waiting for you", cls: "bg-amber-50 text-amber-700" },
  approved: { label: "Scheduled", cls: "bg-sky-50 text-sky-700" },
  sending: { label: "Sending", cls: "bg-sky-50 text-sky-700" },
  sent: { label: "Sent", cls: "bg-emerald-50 text-emerald-700" },
  failed: { label: "Failed", cls: "bg-rose-50 text-rose-700" },
  blocked: { label: "Blocked", cls: "bg-rose-50 text-rose-700" },
  cancelled: { label: "Cancelled", cls: "bg-slate-100 text-slate-500" },
};

export function Pill({ s }: { s: { label: string; cls: string } }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>;
}

const DUBAI = 4 * 3_600_000;
export function dubaiTime(d: Date | null) {
  if (!d) return "—";
  return new Date(d.getTime() + DUBAI).toISOString().replace("T", " ").slice(0, 16);
}
