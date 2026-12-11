/** Finding and combining leads that are the same person. */
export type Contact = { id: string; phone: string | null; email: string | null };

const emailKey = (e: string | null) => e?.trim().toLowerCase() || null;

export function sameContact(a: Contact, b: Contact) {
  return (!!a.phone && a.phone === b.phone) || (!!emailKey(a.email) && emailKey(a.email) === emailKey(b.email));
}

/** Groups of two or more sharing a phone or an email (A and C group together when both match B). */
export function groupDuplicates<T extends Contact>(rows: T[]): T[][] {
  const root = new Map(rows.map((r) => [r.id, r.id]));
  const find = (id: string): string => {
    while (root.get(id) !== id) id = root.get(id)!;
    return id;
  };
  const first = new Map<string, string>();
  for (const r of rows) {
    for (const key of [r.phone && `p:${r.phone}`, emailKey(r.email) && `e:${emailKey(r.email)}`]) {
      if (!key) continue;
      const seen = first.get(key);
      if (seen) root.set(find(r.id), find(seen));
      else first.set(key, r.id);
    }
  }
  const groups = new Map<string, T[]>();
  for (const r of rows) groups.set(find(r.id), [...(groups.get(find(r.id)) ?? []), r]);
  return [...groups.values()].filter((g) => g.length > 1);
}

type Mergeable = {
  phone: string | null; email: string | null; propertyType: string | null; area: string | null; bedrooms: number | null;
  budgetMin: number | null; budgetMax: number | null; message: string | null; externalRef: string | null;
  status: string; assignedToId: string | null; firstResponseAt: Date | null; lastActivityAt: Date; createdAt: Date;
};
const FILL = ["phone", "email", "propertyType", "area", "bedrooms", "message", "externalRef", "assignedToId"] as const;

/** What the kept lead gains: its own details always win, the other only fills gaps. */
export function mergeLeads<T extends Mergeable>(keep: T, other: T): Partial<T> {
  const out: Partial<Mergeable> = {};
  for (const k of FILL) if (keep[k] == null && other[k] != null) (out as Record<string, unknown>)[k] = other[k];
  // A budget is one fact: never mix one lead's minimum with the other's maximum.
  if (keep.budgetMin == null && keep.budgetMax == null && (other.budgetMin ?? other.budgetMax) != null) Object.assign(out, { budgetMin: other.budgetMin, budgetMax: other.budgetMax });
  if (keep.status === "new" && other.status !== "new" && other.status !== "lost") out.status = other.status;
  if (other.firstResponseAt && (!keep.firstResponseAt || other.firstResponseAt < keep.firstResponseAt)) out.firstResponseAt = other.firstResponseAt;
  if (other.lastActivityAt > keep.lastActivityAt) out.lastActivityAt = other.lastActivityAt;
  if (other.createdAt < keep.createdAt) out.createdAt = other.createdAt;
  return out as Partial<T>;
}
