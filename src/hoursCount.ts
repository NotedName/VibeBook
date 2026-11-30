import { toMinutes } from "./availability";
import { spanMinutes } from "./weeks";

/**
 * How many minutes a shift counts for. When rounding is on, time in and time out are rounded to the nearest half hour and, unless
 * early arrival and overtime are allowed, held inside the scheduled day. Then the break comes off. So with a schedule of 7:30 AM to 5:30 PM,
 * clocking in at 7:13 and out at 5:35 counts as 7:30 to 5:30, which is 10 hours, minus a 1 hour break = 9 hours.
 * The real clock-in and clock-out times are always kept; only the counted minutes change.
 */
export type CountRule = { round: boolean; /** also count time before the scheduled start and after the scheduled end */ countExtra: boolean; start?: string; end?: string };

let current: CountRule = { round: false, countExtra: false };
/** Set by the app from the person's settings and schedule (see Shell.tsx), so every place that saves hours counts the same way. */
export const setCountRule = (r: CountRule) => { current = r; };
export const getCountRule = () => current;

const half = (m: number) => Math.round(m / 30) * 30;

export function countedMinutes(clockIn: string, clockOut: string, breakMinutes = 0, rule: CountRule = current): number {
  const raw = spanMinutes(clockIn, clockOut);
  const a = toMinutes(clockIn), b = toMinutes(clockOut);
  if (!rule.round || !(b > a)) return Math.max(0, raw - breakMinutes); // an overnight shift is counted as it was
  let from = half(a), to = half(b);
  if (!rule.countExtra && rule.start && rule.end) { from = Math.max(from, toMinutes(rule.start)); to = Math.min(to, toMinutes(rule.end)); }
  if (to <= from) return Math.max(0, raw - breakMinutes);
  return halfHours(Math.max(0, to - from - breakMinutes)); // a 45 minute break still leaves a whole or half hour to count
}

/** Rounds minutes to the nearest half hour, so totals are whole and half hours that are easy to add up. */
export const halfHours = (minutes: number) => Math.round(minutes / 30) * 30;

/** Minutes as they are shown in totals: to the half hour when rounding is on, exact when it is off. */
export const shownMinutes = (minutes: number) => (current.round ? halfHours(minutes) : minutes);

/** "09:00" for 540 minutes: the way an attendance record shows a day's total. */
export const hhmm = (minutes: number) => { const t = Math.max(0, Math.round(minutes)); return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
