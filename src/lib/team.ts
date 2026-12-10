/** The company's hierarchy: what each person is, which department they're in and who they report to. */

export const LEVELS = {
  owner: { label: "Owner", hint: "Sees the whole company" },
  head: { label: "Head", hint: "Runs a department. Sees their managers and everyone below them" },
  manager: { label: "Manager", hint: "Runs a team. Sees everyone who reports to them" },
  agent: { label: "Agent", hint: "Sees their own leads and deals" },
  support: { label: "Support", hint: "Admin or marketing. Gets no new leads" },
} as const;
export type Level = keyof typeof LEVELS;
/** Levels an owner can give someone. */
export const GIVEN_LEVELS = ["head", "manager", "agent", "support"] as const;
export const leads = (l: Level) => l === "owner" || l === "head" || l === "manager";

export const DEPARTMENTS = ["Sales", "Off-plan", "Leasing", "Telesales", "Marketing", "Admin"] as const;

export type Link = { id: string; managerId: string | null };

/** Everyone below a person, at any depth (never the person themselves, and safe if links ever loop). */
export function reportsUnder(id: string, people: Link[]): string[] {
  const below = new Map<string, string[]>();
  for (const p of people) if (p.managerId) below.set(p.managerId, [...(below.get(p.managerId) ?? []), p.id]);
  const seen = new Set([id]);
  const out: string[] = [];
  const queue = [id];
  while (queue.length) {
    for (const next of below.get(queue.shift()!) ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      out.push(next);
      queue.push(next);
    }
  }
  return out;
}

/** Whether putting a person under this manager would make a circle. */
export const makesLoop = (id: string, managerId: string, people: Link[]) => id === managerId || reportsUnder(id, people).includes(managerId);

/**
 * Whose work a person may see: null means the whole company.
 * Until the owner has said who reports to whom, managers see everyone, as they always have.
 */
export function visibleTeam(me: { id: string; role: "owner" | "manager" | "agent" }, people: Link[]): string[] | null {
  if (me.role === "owner") return null;
  if (me.role === "agent") return [me.id];
  return people.some((p) => p.managerId) ? [me.id, ...reportsUnder(me.id, people)] : null;
}
