// What My day shows for a date: the six summary tiles and the warning banners.
// Kept apart from the screen so it can be tested.

import type { DayEntries } from '../db/types';
import type { ISODate, Time24 } from './dates';
import { checkDay, eveningReadingDue, missingForDay, type MissingOptions } from './missing';

export interface Tile {
  value: string;
  label: string;
  /** Orange: something is missing. The banner below says what. */
  warn: boolean;
}

export interface Banner {
  kind: 'bp' | 'symptoms';
  title: string;
  body: string;
  action: string;
}

export interface DaySummary {
  tiles: Tile[];
  banners: Banner[];
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export function summarizeDay(
  date: ISODate,
  entries: DayEntries,
  water: number,
  opts: MissingOptions & { now: Time24 },
): DaySummary {
  const isToday = date === opts.today;
  const missing = missingForDay(date, checkDay(entries), opts);

  // Today, the evening reading is "not done yet" from noon on. Earlier days follow the missing-day rules.
  const bpBanner = isToday ? opts.now >= '12:00' && eveningReadingDue(entries.bp) : missing.missingPmBp;
  // Today only once the evening is over (10 PM); see missing.ts.
  const symptomsBanner = missing.missingSymptoms;

  const sessionsTaken = new Set(entries.bp.filter((e) => e.status === 'taken').map((e) => e.session)).size;
  const symptomCount = entries.symptoms.reduce((n, e) => n + e.items.length + (e.other ? 1 : 0), 0);
  const stools = entries.stool.length;
  const meals = entries.food.length;

  const tiles: Tile[] = [
    { value: `${sessionsTaken} of 2`, label: 'blood pressure readings', warn: bpBanner },
    { value: String(stools), label: plural(stools, 'bowel movement', 'bowel movements'), warn: false },
    { value: String(meals), label: plural(meals, 'meal logged', 'meals logged'), warn: false },
    entries.symptoms.length
      ? { value: String(symptomCount), label: plural(symptomCount, 'symptom', 'symptoms'), warn: false }
      : { value: '–', label: 'symptom check-in', warn: symptomsBanner },
    { value: String(water), label: plural(water, 'glass of water', 'glasses of water'), warn: false },
    { value: String(entries.stool.filter((e) => e.bristol === 7).length), label: 'Type 7s', warn: false },
  ];

  const banners: Banner[] = [];
  if (bpBanner) {
    banners.push({
      kind: 'bp',
      title: 'Evening blood pressure',
      body: isToday ? 'Not done yet' : 'Nothing logged for the evening reading.',
      action: isToday ? 'Do it now' : 'Add now',
    });
  }
  if (symptomsBanner) {
    banners.push({
      kind: 'symptoms',
      title: 'How you felt',
      body: isToday
        ? 'No symptom check-in today. "I feel fine" counts too.'
        : 'No symptom check-in this day. "I feel fine" counts too.',
      action: 'Add now',
    });
  }
  return { tiles, banners };
}
