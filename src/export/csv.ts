// CSV: "Plain list of every entry". One row per entry, oldest first, with a
// readable description, so it opens cleanly in any spreadsheet or text app.

import type { AnyEntry } from '../db/types';
import { BLOOD_LABELS, FOOD_TAG_LABELS, STOOL_COLOR_LABELS } from '../db/types';
import { mergeByTime } from '../db/repo';
import { fullDate } from '../lib/dates';
import {
  bpDetail, entryWhen, mealName, stoolSummary, symptomSummary,
} from '../lib/summary';
import type { ExportData } from './data';

/** Quote a value if it has commas, quotes, or line breaks. */
export function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Type and a full description of one entry. */
export function describeEntry(item: AnyEntry): [string, string] {
  switch (item.kind) {
    case 'bp': {
      const e = item.entry;
      const parts = [bpDetail(e)];
      if (e.status === 'taken' && e.readings !== undefined) parts.push(`readings ${e.readings === 'many' ? 'many' : e.readings}`);
      if (e.fingerPulse !== undefined) parts.push(`finger pulse ${e.fingerPulse}`);
      if (e.o2 !== undefined) parts.push(`O2 ${e.o2}%`);
      if (e.pi !== undefined) parts.push(`PI ${e.pi}%`);
      if (e.notes) parts.push(`notes: ${e.notes}`);
      return [`Blood pressure (${e.session})`, parts.join(' · ')];
    }
    case 'stool': {
      const e = item.entry;
      return ['Bowel movement', `${stoolSummary(e)} · ${STOOL_COLOR_LABELS[e.color].toLowerCase()} · blood: ${BLOOD_LABELS[e.blood].toLowerCase()}`];
    }
    case 'food': {
      const e = item.entry;
      const tags = e.tags.map((t) => FOOD_TAG_LABELS[t].toLowerCase()).join(', ');
      return [mealName(e), tags ? `${e.text} · ${tags}` : e.text];
    }
    case 'symptoms': {
      return ['Symptoms', symptomSummary(item.entry)];
    }
  }
}

export function toCsv(d: ExportData): string {
  const lines = [['Date', 'Time', 'Type', 'Details'].join(',')];
  for (const item of mergeByTime(d.entries)) {
    const [type, details] = describeEntry(item);
    lines.push([fullDate(item.entry.date), entryWhen(item.entry), type, details].map(csvCell).join(','));
  }
  for (const w of d.water) {
    lines.push([fullDate(w.date), '', 'Water', w.glasses === 1 ? '1 glass' : `${w.glasses} glasses`].map(csvCell).join(','));
  }
  // Byte order mark so Excel reads the "·" and other characters correctly.
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
