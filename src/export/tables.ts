// Column-by-column layout of each kind of entry, used for the Excel tabs and the
// tables at the end of the PDF. One definition, so both always agree.

import {
  BLOOD_LABELS, BP_STATUS_LABELS, BRISTOL_LABELS, FOOD_TAG_LABELS, MEAL_LABELS, SEVERITY_LABELS,
  STOOL_COLOR_LABELS, SYMPTOMS, SYMPTOM_LABELS,
  type BpEntry, type FoodEntry, type StoolEntry, type SymptomEntry, type WaterDay,
} from '../db/types';
import { fullDate } from '../lib/dates';
import { entryWhen } from '../lib/summary';
import type { ExportData } from './data';

export type CellValue = string | number | boolean | null;

export interface Column<T> {
  header: string;
  /** Width in characters (Excel). */
  width: number;
  value: (row: T) => CellValue;
  /** Leave the column out of the short PDF tables. */
  pdf?: false;
}

export interface Table<T = unknown> {
  /** Tab name in Excel and heading in the PDF. */
  name: string;
  columns: Column<T>[];
  rows: T[];
}

const yesNo = (b: boolean | undefined) => (b === undefined ? null : b ? 'Yes' : 'No');
const opt = <T>(v: T | undefined) => (v === undefined ? null : v);

const dateCol = <T extends { date: string }>(): Column<T> => ({ header: 'Date', width: 12, value: (e) => fullDate(e.date) });
const timeCol = <T extends { time: string; timeLabel?: string }>(): Column<T> => ({
  header: 'Time', width: 10, value: (e) => entryWhen(e as never),
});

export function bpColumns(rows: BpEntry[]): Column<BpEntry>[] {
  const cols: Column<BpEntry>[] = [
    dateCol(),
    timeCol(),
    { header: 'Session', width: 9, value: (e) => e.session },
    { header: 'Status', width: 10, value: (e) => BP_STATUS_LABELS[e.status] },
    { header: 'Top number', width: 11, value: (e) => opt(e.systolic) },
    { header: 'Bottom number', width: 11, value: (e) => opt(e.diastolic) },
    { header: 'Pulse', width: 8, value: (e) => opt(e.pulse) },
    { header: 'AFib', width: 7, value: (e) => yesNo(e.afib) },
    { header: 'IR', width: 7, value: (e) => yesNo(e.ir) },
    { header: 'Readings', width: 9, value: (e) => (e.readings === undefined ? null : e.readings === 'many' ? 'Many' : e.readings) },
  ];
  // "Retries" only comes from his old spreadsheet, so only show it when there is some.
  if (rows.some((e) => e.retries !== undefined)) {
    cols.push({ header: 'Retries', width: 8, value: (e) => opt(e.retries), pdf: false });
  }
  cols.push(
    { header: 'Finger pulse', width: 11, value: (e) => opt(e.fingerPulse) },
    { header: 'O2 %', width: 7, value: (e) => opt(e.o2) },
    { header: 'PI %', width: 7, value: (e) => opt(e.pi) },
    { header: 'Notes', width: 30, value: (e) => e.notes ?? null },
  );
  return cols;
}

export const stoolColumns: Column<StoolEntry>[] = [
  dateCol(),
  timeCol(),
  { header: 'Type', width: 6, value: (e) => e.bristol },
  { header: 'Looks like', width: 24, value: (e) => BRISTOL_LABELS[e.bristol], pdf: false },
  { header: 'Color', width: 14, value: (e) => STOOL_COLOR_LABELS[e.color] },
  { header: 'Blood', width: 22, value: (e) => BLOOD_LABELS[e.blood] },
  { header: 'Description', width: 30, value: (e) => e.description ?? null },
];

export const foodColumns: Column<FoodEntry>[] = [
  dateCol(),
  timeCol(),
  { header: 'Meal', width: 14, value: (e) => MEAL_LABELS[e.meal] },
  { header: 'What he had', width: 40, value: (e) => e.text },
  { header: 'Tags', width: 30, value: (e) => e.tags.map((t) => FOOD_TAG_LABELS[t]).join(', ') || null },
];

/** One column per symptom with its severity, so a doctor can sort or count them. */
export const symptomColumns: Column<SymptomEntry>[] = [
  dateCol(),
  timeCol(),
  { header: 'Felt fine', width: 9, value: (e) => (e.feltFine ? 'Yes' : 'No') },
  ...SYMPTOMS.map((name): Column<SymptomEntry> => ({
    header: SYMPTOM_LABELS[name].short,
    width: 12,
    value: (e) => {
      const item = e.items.find((i) => i.name === name);
      return item ? SEVERITY_LABELS[item.severity] : null;
    },
    pdf: false,
  })),
  {
    header: 'Symptoms',
    width: 40,
    value: (e) => e.items.map((i) => `${SYMPTOM_LABELS[i.name].short} (${SEVERITY_LABELS[i.severity].toLowerCase()})`).join(', ') || null,
  },
  { header: 'Anything else', width: 30, value: (e) => e.other ?? null },
];

export const waterColumns: Column<WaterDay>[] = [
  { header: 'Date', width: 12, value: (w) => fullDate(w.date) },
  { header: 'Glasses of water', width: 16, value: (w) => w.glasses },
];

/** The tables for an export, in a fixed order, skipping kinds that weren't chosen. */
export function exportTables(d: ExportData): Table<never>[] {
  const t: Table<never>[] = [];
  if (d.kinds.includes('bp')) t.push({ name: 'Blood pressure', columns: bpColumns(d.entries.bp), rows: d.entries.bp } as never);
  if (d.kinds.includes('stool')) t.push({ name: 'Bowel movements', columns: stoolColumns, rows: d.entries.stool } as never);
  if (d.kinds.includes('food')) t.push({ name: 'Food', columns: foodColumns, rows: d.entries.food } as never);
  if (d.kinds.includes('symptoms')) t.push({ name: 'Symptoms', columns: symptomColumns, rows: d.entries.symptoms } as never);
  if (d.kinds.includes('water')) t.push({ name: 'Water', columns: waterColumns, rows: d.water } as never);
  return t;
}
