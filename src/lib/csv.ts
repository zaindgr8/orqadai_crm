/** One CSV cell. Text a spreadsheet would run as a formula is shown as text. */
export function csvCell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (typeof v !== "number" && /^[\s]*[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
