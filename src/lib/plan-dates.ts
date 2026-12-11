/** The date (YYYY-MM-DD) this many months after another; 31 Jan + 1 month is the last day of February. */
export function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

/** A moment as the date it is in Dubai. */
export const dubaiDay = (ms: number) => new Date(ms + 4 * 3_600_000).toISOString().slice(0, 10);
