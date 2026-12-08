/**
 * Send windows in Dubai time (UTC+4, no daylight saving). Cold email goes out only in office
 * hours, so it lands while people read mail; Saturday and Sunday are the UAE weekend.
 */
const DUBAI = 4 * 3_600_000;
const HOUR = 3_600_000;

export type SendWindow = { sendStartHour: number; sendEndHour: number; weekdaysOnly: boolean };

function dubai(d: Date) {
  const t = new Date(d.getTime() + DUBAI);
  return { hour: t.getUTCHours() + t.getUTCMinutes() / 60, day: t.getUTCDay() };
}

const workday = (day: number, w: SendWindow) => !w.weekdaysOnly || (day !== 0 && day !== 6);

export function inWindow(d: Date, w: SendWindow) {
  const { hour, day } = dubai(d);
  return workday(day, w) && hour >= w.sendStartHour && hour < w.sendEndHour;
}

/** The first moment at or after `d` inside the window. */
export function nextWindowStart(d: Date, w: SendWindow): Date {
  if (inWindow(d, w)) return d;
  // Walk forward hour by hour (at most 8 days), then snap to the window's opening minute.
  const start = new Date(Math.ceil(d.getTime() / HOUR) * HOUR);
  for (let t = start.getTime(); t < start.getTime() + 8 * 24 * HOUR; t += HOUR) {
    if (inWindow(new Date(t), w)) return new Date(t);
  }
  return d;
}

/** Midnight in Dubai at the start of `d`'s Dubai day, as a UTC instant (for daily limits). */
export function dubaiDayStart(d: Date) {
  const t = d.getTime() + DUBAI;
  return new Date(t - (t % (24 * HOUR)) - DUBAI);
}
