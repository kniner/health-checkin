// One-line descriptions of entries, used by the "Earlier today" lists now and by
// Home ("Today so far") and My day later. Wording follows the mockups.

import { formatTime } from './dates';
import {
  BP_STATUS_LABELS, BRISTOL_LABELS, FOOD_TAG_LABELS, MEAL_LABELS, SEVERITY_LABELS, SYMPTOM_LABELS,
  type BaseEntry, type BpEntry, type FoodEntry, type StoolEntry, type SymptomEntry,
} from '../db/types';

/** "a", "a and b", "a, b, and c" (Oxford comma). */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join('');
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "9:30 AM", or the imported label like "Morning". */
export function entryWhen(e: BaseEntry): string {
  return e.timeLabel ?? formatTime(e.time);
}

/** "95/74 · pulse 80", or "Forgot" when no reading was taken. */
export function bpSummary(e: BpEntry): string {
  if (e.status !== 'taken') return BP_STATUS_LABELS[e.status];
  return `${e.systolic}/${e.diastolic} · pulse ${e.pulse}`;
}

/** "95/74 · pulse 80 · AFib yes · IR yes" (My day). */
export function bpDetail(e: BpEntry): string {
  if (e.status !== 'taken') return BP_STATUS_LABELS[e.status];
  const parts = [bpSummary(e)];
  if (e.afib !== undefined) parts.push(`AFib ${e.afib ? 'yes' : 'no'}`);
  if (e.ir !== undefined) parts.push(`IR ${e.ir ? 'yes' : 'no'}`);
  return parts.join(' · ');
}

/** "Type 5 · soft blobs", or "Type 7 · very loose, water-like" when he described it. */
export function stoolSummary(e: StoolEntry): string {
  return `Type ${e.bristol} · ${e.description ?? lowerFirst(BRISTOL_LABELS[e.bristol])}`;
}

export function mealName(e: FoodEntry): string {
  return MEAL_LABELS[e.meal];
}

export function foodSummary(e: FoodEntry): string {
  return e.text;
}

/** "Turkey sandwich, chips, coffee · caffeine" (My day). */
export function foodDetail(e: FoodEntry): string {
  if (!e.tags.length) return e.text;
  return `${e.text} · ${e.tags.map((t) => lowerFirst(FOOD_TAG_LABELS[t])).join(', ')}`;
}

/** "Heart racing (moderate), stomach cramps (mild)", or "Feeling fine". */
export function symptomSummary(e: SymptomEntry): string {
  if (e.feltFine) return 'Feeling fine';
  const parts = e.items.map(
    (i, n) => `${n === 0 ? SYMPTOM_LABELS[i.name].short : lowerFirst(SYMPTOM_LABELS[i.name].short)} (${lowerFirst(SEVERITY_LABELS[i.severity])})`,
  );
  if (e.other) parts.push(parts.length ? lowerFirst(e.other) : upperFirst(e.other));
  return parts.join(', ');
}

/** "2 symptoms" (Home list). */
export function symptomCount(e: SymptomEntry): string {
  if (e.feltFine) return 'Feeling fine';
  const n = e.items.length + (e.other ? 1 : 0);
  return n === 1 ? '1 symptom' : `${n} symptoms`;
}
