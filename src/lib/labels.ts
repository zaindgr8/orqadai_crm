import type { DealStage, DealType, LeadSource, LeadStatus, ListingStatus, LostReason, OrgStatus, Priority, ProjectStatus, Purpose, TaskType, UnitStatus } from "@/server/db/schema";

export const SOURCE_LABELS: Record<LeadSource, string> = {
  property_finder: "Property Finder",
  bayut: "Bayut",
  dubizzle: "Dubizzle",
  meta: "Meta Ads",
  google: "Google Ads",
  website: "Website",
  whatsapp: "WhatsApp",
  referral: "Referral",
  walk_in: "Walk-in",
  other: "Other",
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  google_form: "Google Form",
  qr_code: "QR code",
  email: "Email",
};

/** Sources grouped the way managers think about them. */
export const SOURCE_GROUPS: { label: string; sources: LeadSource[] }[] = [
  { label: "Portals", sources: ["property_finder", "bayut", "dubizzle"] },
  { label: "Ads and social", sources: ["meta", "facebook", "instagram", "google", "tiktok", "linkedin"] },
  { label: "Direct", sources: ["website", "google_form", "whatsapp", "email", "qr_code", "referral", "walk_in", "other"] },
];

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  call: "Call",
  callback: "Call back",
  meeting: "Meeting",
  site_visit: "Site visit",
  follow_up: "Follow-up",
  other: "Other",
};

export const TASK_TYPE_STYLES: Record<TaskType, string> = {
  call: "bg-coral-soft text-coral-dark",
  callback: "bg-mint-soft text-brand-dark",
  meeting: "bg-sand text-ink",
  site_visit: "bg-brand text-white",
  follow_up: "bg-slate-100 text-slate-600",
  other: "bg-slate-100 text-slate-600",
};

export const LOST_REASON_LABELS: Record<LostReason, string> = {
  not_interested: "Not interested",
  dropped: "Dropped / no reply",
  budget: "Budget too low",
  bought_elsewhere: "Bought or rented elsewhere",
  unreachable: "Wrong or unreachable number",
  other: "Other",
};

export const ORG_STATUS_LABELS: Record<OrgStatus, string> = { pending: "Waiting for approval", active: "Active", suspended: "Suspended", rejected: "Rejected" };

export const LISTING_STATUS_LABELS: Record<ListingStatus, string> = {
  draft: "Draft",
  live: "Live",
  reserved: "Reserved",
  sold: "Sold",
  rented: "Rented",
  archived: "Archived",
};

export const LISTING_STATUS_STYLES: Record<ListingStatus, string> = {
  draft: "bg-sand text-ink",
  live: "bg-mint-soft text-brand-dark",
  reserved: "bg-amber-50 text-amber-800",
  sold: "bg-ink text-white",
  rented: "bg-ink text-white",
  archived: "bg-slate-100 text-slate-500",
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  off_plan: "Off-plan",
  under_construction: "Under construction",
  ready: "Ready",
};

export const UNIT_STATUS_LABELS: Record<UnitStatus, string> = { available: "Available", reserved: "Reserved", sold: "Sold" };
export const UNIT_STATUS_STYLES: Record<UnitStatus, string> = {
  available: "bg-mint-soft text-brand-dark",
  reserved: "bg-amber-50 text-amber-800",
  sold: "bg-ink text-white",
};

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Follow-up",
  qualified: "Qualified",
  viewing: "Site visit",
  negotiation: "Negotiating",
  won: "Closed",
  lost: "Lost",
};

export const STATUS_STYLES: Record<LeadStatus, string> = {
  // Orqad pipeline stage colours (brand identity, CRM 03): always these.
  new: "bg-stage-new text-[#1d4f91]",
  contacted: "bg-stage-follow text-[#7a5600]",
  qualified: "bg-stage-qualified text-[#11693f]",
  viewing: "bg-stage-qualified text-[#11693f]",
  negotiation: "bg-stage-proposal text-coral-dark",
  won: "bg-stage-won text-violet",
  lost: "bg-stage-lost text-slate-500",
};

export const PURPOSE_LABELS: Record<Purpose, string> = {
  buy: "Buy",
  rent: "Rent",
  sell: "Sell",
  let: "Let out",
};

export const PRIORITY_STYLES: Record<Priority, string> = {
  high: "bg-coral-soft text-coral-dark",
  medium: "bg-amber-100 text-amber-700",
  low: "bg-slate-100 text-slate-600",
};

export function formatMoney(value: number | null | undefined, currency = "AED") {
  if (value == null) return "—";
  if (value >= 1_000_000) return `${currency} ${(value / 1_000_000).toFixed(value % 1_000_000 ? 2 : 0)}M`;
  if (value >= 1_000) return `${currency} ${Math.round(value / 1_000)}K`;
  return `${currency} ${value}`;
}

export function formatBudget(min: number | null, max: number | null, currency = "AED") {
  if (min == null && max == null) return "—";
  if (min != null && max != null) return `${formatMoney(min, currency)} – ${formatMoney(max, currency).replace(`${currency} `, "")}`;
  return min != null ? `From ${formatMoney(min, currency)}` : `Up to ${formatMoney(max, currency)}`;
}

export function formatPhone(phone: string | null) {
  if (!phone) return "—";
  phone = phone.replace(/\D/g, "");
  if (phone.startsWith("971") && phone.length === 12) {
    return `+971 ${phone.slice(3, 5)} ${phone.slice(5, 8)} ${phone.slice(8)}`;
  }
  return `+${phone}`;
}

export function timeAgo(date: Date) {
  const s = Math.round((Date.now() - date.getTime()) / 1000);
  const abs = Math.abs(s);
  const fmt = (n: number, unit: string) => {
    const v = Math.round(n);
    const label = `${v} ${unit}${v === 1 ? "" : "s"}`;
    return s >= 0 ? `${label} ago` : `in ${label}`;
  };
  if (abs < 60) return s >= 0 ? "just now" : "in a moment";
  if (abs < 3600) return fmt(abs / 60, "min");
  if (abs < 86400) return fmt(abs / 3600, "hour");
  return fmt(abs / 86400, "day");
}

/** Current time in ms. Server components render once per request, so this is stable per render. */
export function nowMs() {
  return Date.now();
}

export const DEAL_STAGE_LABELS: Record<DealStage, string> = {
  booked: "Booked",
  invoiced: "Invoiced",
  collected: "Collected",
  cancelled: "Cancelled",
};

export const DEAL_STAGE_STYLES: Record<DealStage, string> = {
  booked: "bg-sand text-ink",
  invoiced: "bg-amber-100 text-amber-800",
  collected: "bg-mint-soft text-brand-dark",
  cancelled: "bg-slate-100 text-slate-500 line-through",
};

export const DEAL_TYPE_LABELS: Record<DealType, string> = { sale: "Ready sale", off_plan: "Off-plan", rent: "Rental" };

export const CALL_OUTCOME_LABELS = { connected: "Connected", no_answer: "No answer", busy: "Busy / declined", wrong_number: "Wrong number" } as const;
export type CallOutcome = keyof typeof CALL_OUTCOME_LABELS;
