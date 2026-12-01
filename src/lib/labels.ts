import type { LeadSource, LeadStatus, Priority, Purpose } from "@/server/db/schema";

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
  // Coral is reserved for new leads; teal family for work in progress; ink for closed.
  new: "bg-coral-soft text-coral-dark",
  contacted: "bg-mint-soft text-brand-dark",
  qualified: "bg-mint-soft text-brand-dark",
  viewing: "bg-mint-soft text-brand-dark",
  negotiation: "bg-sand text-ink",
  won: "bg-ink text-white",
  lost: "bg-slate-100 text-slate-500",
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
