// Wording for the Home screen, kept apart from the screen so it can be tested.

import type { AnyEntry, BpEntry } from '../db/types';
import { bpSummary, entryWhen, mealName, symptomCount } from './summary';
import type { Time24 } from './dates';

/**
 * The line under "Blood pressure check-in". In the morning it's about the
 * morning reading; from noon on it's about the evening reading.
 */
export function bpStatusLine(todayBp: BpEntry[], now: Time24): string {
  const hasAm = todayBp.some((e) => e.session === 'AM');
  const hasPm = todayBp.some((e) => e.session === 'PM');
  if (now < '12:00') return hasAm ? 'Morning reading done' : 'Morning reading not done yet';
  if (!hasPm) return 'Evening reading not done yet';
  return hasAm ? 'Both readings done today' : 'Evening reading done';
}

/** One row of "Today so far": "9:30 AM · Blood pressure" and "95/74 · 80". */
export function todayRow(item: AnyEntry): { label: string; value: string } {
  const when = entryWhen(item.entry);
  switch (item.kind) {
    case 'bp': {
      const e = item.entry;
      return {
        label: `${when} · Blood pressure`,
        value: e.status === 'taken' ? `${e.systolic}/${e.diastolic} · ${e.pulse}` : bpSummary(e),
      };
    }
    case 'stool':
      return { label: `${when} · Bowel movement`, value: `Type ${item.entry.bristol}` };
    case 'food':
      // Just the first thing he wrote ("Turkey sandwich"), so the row stays on one line.
      return { label: `${when} · ${mealName(item.entry)}`, value: item.entry.text.split(',')[0].trim() };
    case 'symptoms':
      return { label: `${when} · Symptoms`, value: symptomCount(item.entry) };
  }
}
