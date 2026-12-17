// Date and time helpers.
//
// Every date in the app is a local calendar date stored as "YYYY-MM-DD", and every
// time is a local 24-hour "HH:MM". Never use toISOString() for these: it converts to
// UTC, which would file a 9 PM reading under the next day.

export type ISODate = string; // "YYYY-MM-DD"
export type Time24 = string; // "HH:MM"

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toTime24(d: Date): Time24 {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isISODate(s: unknown): s is ISODate {
  if (typeof s !== 'string') return false;
  const m = ISO_RE.exec(s);
  if (!m) return false;
  const d = parseISODate(s);
  return toISODate(d) === s; // rejects 2026-02-30 and similar
}

export function isTime24(s: unknown): s is Time24 {
  return typeof s === 'string' && TIME_RE.test(s);
}

/** Local midnight on the given date. */
export function parseISODate(s: ISODate): Date {
  const m = ISO_RE.exec(s);
  if (!m) throw new Error(`Not a date: ${s}`);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISODate(now);
}

export function nowTime(now: Date = new Date()): Time24 {
  return toTime24(now);
}

export function addDays(date: ISODate, n: number): ISODate {
  const d = parseISODate(date);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** Whole days from a to b (b - a). Safe across daylight saving changes. */
export function daysBetween(a: ISODate, b: ISODate): number {
  const ua = Date.UTC(...ymd(a));
  const ub = Date.UTC(...ymd(b));
  return Math.round((ub - ua) / 86_400_000);
}

function ymd(date: ISODate): [number, number, number] {
  const d = parseISODate(date);
  return [d.getFullYear(), d.getMonth(), d.getDate()];
}

/** Inclusive list of dates from start to end. */
export function dateRange(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** "Fri 11/27" */
export function shortDate(date: ISODate): string {
  const d = parseISODate(date);
  return `${DAY_SHORT[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}`;
}

/** "Friday 11/27" (My day header) */
export function dayTitle(date: ISODate): string {
  const d = parseISODate(date);
  return `${DAY_LONG[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}`;
}

/** "Friday, November 27" (Home greeting) */
export function longDate(date: ISODate): string {
  const d = parseISODate(date);
  return `${DAY_LONG[d.getDay()]}, ${MONTH_LONG[d.getMonth()]} ${d.getDate()}`;
}

/** "11/27/2026" */
export function fullDate(date: ISODate): string {
  const d = parseISODate(date);
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`;
}

/** "November 2026" */
export function monthTitle(year: number, month0: number): string {
  return `${MONTH_LONG[month0]} ${year}`;
}

/** "November 27" (calendar day labels) */
export function monthDay(date: ISODate): string {
  const d = parseISODate(date);
  return `${MONTH_LONG[d.getMonth()]} ${d.getDate()}`;
}

/** "14:40" -> "2:40 PM" */
export function formatTime(time: Time24): string {
  const m = TIME_RE.exec(time);
  if (!m) return time;
  const h = Number(m[1]);
  const suffix = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m[2]} ${suffix}`;
}

/** Morning reading before noon, evening reading from noon on. */
export function sessionForTime(time: Time24): 'AM' | 'PM' {
  return Number(time.slice(0, 2)) < 12 ? 'AM' : 'PM';
}

/** "Today", "Yesterday", or null. */
export function relativeDay(date: ISODate, today: ISODate): 'Today' | 'Yesterday' | null {
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  return null;
}

/**
 * Weeks for a month calendar, Sunday first. Cells outside the month are null.
 * month0 is 0-based (0 = January).
 */
export function monthGrid(year: number, month0: number): (ISODate | null)[][] {
  const first = new Date(year, month0, 1);
  const daysInMonth = new Date(year, month0 + 1, 0).getDate();
  const cells: (ISODate | null)[] = Array(first.getDay()).fill(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(toISODate(new Date(year, month0, day)));
  while (cells.length % 7) cells.push(null);
  const weeks: (ISODate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
