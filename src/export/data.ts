// What goes into an export: the chosen days and kinds of entries, loaded once
// and shared by the CSV, Excel, and PDF builders.

import { allEntriesInRange, dayReviewsInRange, getSettings, waterInRange } from '../db/repo';
import type { DayEntries, DayReview, EntryKind, WaterDay } from '../db/types';
import { fullDate, type ISODate } from '../lib/dates';

/** What he can choose to send: the four kinds of entries, plus water. */
export type IncludeKind = EntryKind | 'water';

export interface ExportData {
  start: ISODate;
  end: ISODate;
  kinds: IncludeKind[];
  /** Only the chosen kinds; the others are empty lists. */
  entries: DayEntries;
  /** Empty unless water was chosen. */
  water: WaterDay[];
  reviews: DayReview[];
  /** When the export was made, for the PDF header. */
  madeOn: ISODate;
  /** The name typed in on Home, for the PDF title. */
  name?: string;
}

export async function loadExportData(
  start: ISODate,
  end: ISODate,
  kinds: IncludeKind[],
  madeOn: ISODate,
): Promise<ExportData> {
  const [all, water, reviews, settings] = await Promise.all([
    allEntriesInRange(start, end),
    kinds.includes('water') ? waterInRange(start, end) : Promise.resolve([]),
    dayReviewsInRange(start, end),
    getSettings(),
  ]);
  const entries: DayEntries = {
    bp: kinds.includes('bp') ? all.bp : [],
    stool: kinds.includes('stool') ? all.stool : [],
    food: kinds.includes('food') ? all.food : [],
    symptoms: kinds.includes('symptoms') ? all.symptoms : [],
  };
  return { start, end, kinds, entries, water, reviews, madeOn, name: settings.name };
}

export function entryCount(d: ExportData): number {
  return d.entries.bp.length + d.entries.stool.length + d.entries.food.length + d.entries.symptoms.length;
}

/** True when there is at least one entry or water count to send. */
export function hasAnything(d: ExportData): boolean {
  return entryCount(d) > 0 || d.water.length > 0;
}

/** "11/01/2026 to 11/30/2026" */
export function rangeText(d: Pick<ExportData, 'start' | 'end'>): string {
  return d.start === d.end ? fullDate(d.start) : `${fullDate(d.start)} to ${fullDate(d.end)}`;
}

/** "Health check-in 11-01-2026 to 11-30-2026" (no slashes, which files can't have). */
export function fileBaseName(d: Pick<ExportData, 'start' | 'end'>): string {
  return `Health check-in ${rangeText(d).replace(/\//g, '-')}`;
}
