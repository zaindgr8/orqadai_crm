import type { OrgStatus } from "@/server/db/schema";
import { ORG_STATUS_LABELS } from "@/lib/labels";

export function StatusPill({ status }: { status: OrgStatus }) {
  const tone = status === "active" ? "bg-mint-soft text-brand-dark" : status === "pending" ? "bg-coral-soft text-coral-dark" : "bg-slate-100 text-slate-600";
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{ORG_STATUS_LABELS[status]}</span>;
}

export function fmtDate(d: Date) {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dubai" });
}

/** "CRM + Engage", from the products a company has. */
export const productNames = (products: string[]) => [products.includes("crm") && "CRM", products.includes("engage") && "Engage"].filter(Boolean).join(" + ") || "Nothing yet";
