// Which days are "missing something". Used by the calendar (orange days), the
// count under it, and the banners on My day.
//
// Rules (from CLAUDE.md):
// - A past day is missing something when it has no PM blood pressure entry of any
//   status (taken, hunting, forgot, or skipped), or no symptoms entry. "I feel fine"
//   counts as a symptoms entry.
// - Today is only flagged once the evening is over.
// - Future days are never flagged.
//
// Choices Katie made:
// - The evening is over at 10 PM (EVENING_ENDS_AT). From then on, today is flagged
//   on the calendar and My day if it's missing something.
// - Days before the first thing he ever logged are not flagged, so the calendar
//   doesn't turn orange for weeks before he started using the app.

import { dateRange, type ISODate, type Time24 } from './dates';
import type { DayEntries } from '../db/types';

/** Time of day after which today counts as over. null would mean midnight. */
export const EVENING_ENDS_AT: Time24 | null = '22:00';

export interface DayCheck {
  hasPmBp: boolean;
  hasSymptoms: boolean;
}

export function checkDay(day: Pick<DayEntries, 'bp' | 'symptoms'>): DayCheck {
  return {
    hasPmBp: day.bp.some((e) => e.session === 'PM'),
    hasSymptoms: day.symptoms.length > 0,
  };
}

export interface MissingOptions {
  today: ISODate;
  /** Current local time, "HH:MM". */
  now: Time24;
  /** First day to check. Days before it are never flagged. */
  trackingStart?: ISODate;
  eveningEndsAt?: Time24 | null;
}

/** Should this day be checked at all? */
export function isCheckable(date: ISODate, opts: MissingOptions): boolean {
  if (date > opts.today) return false;
  if (opts.trackingStart && date < opts.trackingStart) return false;
  if (date === opts.today) {
    const ends = opts.eveningEndsAt === undefined ? EVENING_ENDS_AT : opts.eveningEndsAt;
    return ends !== null && opts.now >= ends;
  }
  return true;
}

export interface MissingResult {
  missing: boolean;
  missingPmBp: boolean;
  missingSymptoms: boolean;
}

const NOT_MISSING: MissingResult = { missing: false, missingPmBp: false, missingSymptoms: false };

export function missingForDay(date: ISODate, check: DayCheck, opts: MissingOptions): MissingResult {
  if (!isCheckable(date, opts)) return NOT_MISSING;
  const missingPmBp = !check.hasPmBp;
  const missingSymptoms = !check.hasSymptoms;
  return { missing: missingPmBp || missingSymptoms, missingPmBp, missingSymptoms };
}

/**
 * Every day from start to end that is missing something.
 * `entries` may cover a wider range; only bp and symptoms are looked at.
 */
export function missingDays(
  start: ISODate,
  end: ISODate,
  entries: Pick<DayEntries, 'bp' | 'symptoms'>,
  opts: MissingOptions,
): Map<ISODate, MissingResult> {
  const pm = new Set(entries.bp.filter((e) => e.session === 'PM').map((e) => e.date));
  const sym = new Set(entries.symptoms.map((e) => e.date));
  const out = new Map<ISODate, MissingResult>();
  for (const date of dateRange(start, end)) {
    const r = missingForDay(date, { hasPmBp: pm.has(date), hasSymptoms: sym.has(date) }, opts);
    if (r.missing) out.set(date, r);
  }
  return out;
}

/** True when today has no evening reading yet (Home button and My day banner). */
export function eveningReadingDue(todayBp: DayEntries['bp']): boolean {
  return !todayBp.some((e) => e.session === 'PM');
}

