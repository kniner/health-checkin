// PDF: "Short summary with charts, easy to print". A summary page (or two) with
// simple charts, then every entry in tables. Loaded only when he sends data.
//
// Printing rules: everything must read in black and white, so the two lines on
// the blood-pressure chart differ by dash and marker shape, not only by color.
// The built-in Helvetica font only has Latin-1 characters, so the text sticks
// to plain characters (the "·" middle dot is fine).

import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import {
  BP_STATUS_LABELS, FOOD_TAGS, FOOD_TAG_LABELS, SEVERITIES, SEVERITY_LABELS, SYMPTOMS, SYMPTOM_LABELS,
  type BpEntry, type Severity, type SymptomName,
} from '../db/types';
import { daysBetween, fullDate, shortDate } from '../lib/dates';
import { entryWhen, listJoin, stoolSummary } from '../lib/summary';
import { rangeText, type ExportData } from './data';
import { exportTables } from './tables';

const PAGE_W = 612; // US Letter, in points
const PAGE_H = 792;
const M = 48; // margin
const CONTENT_W = PAGE_W - 2 * M;

const INK: [number, number, number] = [28, 28, 26];
const GREY: [number, number, number] = [74, 73, 67];
const LIGHT: [number, number, number] = [205, 201, 190];
const BLUE: [number, number, number] = [31, 86, 179];
const ORANGE: [number, number, number] = [217, 115, 13];

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const round = (n: number) => Math.round(n);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Writes top to bottom, starting a new page when the next block won't fit. */
class Writer {
  y = M;
  constructor(readonly doc: jsPDF) {}

  need(h: number) {
    if (this.y + h > PAGE_H - M) {
      this.doc.addPage();
      this.y = M;
    }
  }

  text(s: string, opts: { size?: number; bold?: boolean; color?: [number, number, number]; gap?: number } = {}) {
    const size = opts.size ?? 11;
    this.doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    this.doc.setFontSize(size);
    this.doc.setTextColor(...(opts.color ?? INK));
    const lines = this.doc.splitTextToSize(s, CONTENT_W) as string[];
    const lh = size * 1.3;
    this.need(lines.length * lh);
    for (const line of lines) {
      this.doc.text(line, M, this.y + size * 0.9);
      this.y += lh;
    }
    this.y += opts.gap ?? 0;
  }

  heading(s: string) {
    this.need(80); // keep a heading with what follows it
    this.y += 10;
    this.text(s, { size: 15, bold: true, gap: 2 });
    this.doc.setDrawColor(...LIGHT);
    this.doc.setLineWidth(1);
    this.doc.line(M, this.y, PAGE_W - M, this.y);
    this.y += 8;
  }

  /** "Label: value" lines in two columns where they fit. */
  facts(rows: [string, string][]) {
    for (const [label, value] of rows) {
      this.doc.setFontSize(11);
      const lines = this.doc.splitTextToSize(value, CONTENT_W - 180) as string[];
      this.need(lines.length * 14.3 + 2);
      this.doc.setFont('helvetica', 'normal');
      this.doc.setTextColor(...GREY);
      this.doc.text(label, M, this.y + 10);
      this.doc.setFont('helvetica', 'bold');
      this.doc.setTextColor(...INK);
      lines.forEach((l, i) => this.doc.text(l, M + 180, this.y + 10 + i * 14.3));
      this.y += lines.length * 14.3 + 2;
    }
    this.y += 4;
  }
}

// ---------------------------------------------------------------------------
// Charts
// ---------------------------------------------------------------------------

interface Series {
  label: string;
  points: { x: number; y: number }[];
  color: [number, number, number];
  dash?: number[];
  marker: 'circle' | 'square';
}

/** A line chart over the date range. x is a day offset from the start (fractions for time of day). */
function lineChart(w: Writer, title: string, series: Series[], days: number, start: string, yUnit: string) {
  const doc = w.doc;
  const H = 170;
  w.need(H + 46);
  w.text(`${title} (${yUnit})`, { size: 11, bold: true, gap: 4 });

  const left = M + 34;
  const right = PAGE_W - M - 6;
  const top = w.y + 4;
  const bottom = top + H - 28;

  const ys = series.flatMap((s) => s.points.map((p) => p.y));
  let lo = Math.floor((Math.min(...ys) - 5) / 10) * 10;
  let hi = Math.ceil((Math.max(...ys) + 5) / 10) * 10;
  if (hi - lo < 40) { lo -= 10; hi += 10; }
  const span = Math.max(days, 1);
  const px = (x: number) => left + ((x + 0.5) / span) * (right - left);
  const py = (y: number) => bottom - ((y - lo) / (hi - lo)) * (bottom - top);

  // Grid and y labels.
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...GREY);
  doc.setLineWidth(0.5);
  const step = hi - lo > 100 ? 20 : 10;
  for (let v = lo; v <= hi; v += step) {
    doc.setDrawColor(...LIGHT);
    doc.line(left, py(v), right, py(v));
    doc.text(String(v), left - 4, py(v) + 3, { align: 'right' });
  }

  // x labels: about six dates.
  const every = Math.max(1, Math.ceil(span / 6));
  for (let d = 0; d < span; d += every) {
    const date = addDaysLocal(start, d);
    doc.text(shortDate(date), px(d), bottom + 12, { align: 'center' });
  }

  for (const s of series) {
    doc.setDrawColor(...s.color);
    doc.setFillColor(...s.color);
    doc.setLineWidth(1.4);
    doc.setLineDashPattern(s.dash ?? [], 0);
    const pts = [...s.points].sort((a, b) => a.x - b.x);
    for (let i = 1; i < pts.length; i++) {
      doc.line(px(pts[i - 1].x), py(pts[i - 1].y), px(pts[i].x), py(pts[i].y));
    }
    doc.setLineDashPattern([], 0);
    for (const p of pts) marker(doc, s, px(p.x), py(p.y));
  }

  // Legend under the chart, with the same dash and marker as each line.
  let lx = left;
  const ly = bottom + 26;
  for (const s of series) {
    doc.setDrawColor(...s.color);
    doc.setFillColor(...s.color);
    doc.setLineWidth(1.4);
    doc.setLineDashPattern(s.dash ?? [], 0);
    doc.line(lx, ly, lx + 24, ly);
    doc.setLineDashPattern([], 0);
    marker(doc, s, lx + 12, ly);
    doc.setFontSize(9);
    doc.setTextColor(...INK);
    doc.text(s.label, lx + 30, ly + 3);
    lx += 30 + doc.getTextWidth(s.label) + 24;
  }
  w.y = ly + 14;
}

function marker(doc: jsPDF, s: Series, x: number, y: number) {
  if (s.marker === 'circle') doc.circle(x, y, 2.6, 'F');
  else {
    doc.setFillColor(255, 255, 255);
    doc.setLineWidth(1.2);
    doc.rect(x - 2.6, y - 2.6, 5.2, 5.2, 'FD');
  }
}

/** Bars for Bristol types 1 to 7, each labeled with its count. */
function bristolBars(w: Writer, counts: number[]) {
  const doc = w.doc;
  const H = 120;
  w.need(H + 30);
  w.text('How many of each type', { size: 11, bold: true, gap: 4 });
  const left = M;
  const barW = 40;
  const gap = 22;
  const top = w.y + 4;
  const bottom = top + H - 30;
  const max = Math.max(...counts, 1);
  doc.setFontSize(9);
  counts.forEach((n, i) => {
    const x = left + i * (barW + gap);
    const h = (n / max) * (bottom - top);
    const loose = i >= 5;
    // Loose types (6 and 7) are orange and hatched, so they stand out in black and white too.
    doc.setFillColor(...(loose ? ORANGE : BLUE));
    if (h > 0) doc.rect(x, bottom - h, barW, h, 'F');
    if (loose && h > 0) {
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(1);
      for (let k = -barW; k < h; k += 7) {
        const y1 = bottom - Math.max(0, k);
        const y2 = bottom - Math.min(h, k + barW);
        const x1 = x + Math.max(0, -k);
        const x2 = x + Math.min(barW, h - k);
        doc.line(x1, y1, x2, y2);
      }
    }
    doc.setTextColor(...INK);
    doc.setFont('helvetica', 'bold');
    doc.text(String(n), x + barW / 2, bottom - h - 4, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.text(`Type ${i + 1}`, x + barW / 2, bottom + 12, { align: 'center' });
  });
  doc.setTextColor(...GREY);
  doc.text('Types 6 and 7 (loose) are striped.', left, bottom + 26);
  w.y = bottom + 34;
}

function addDaysLocal(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

function dayX(start: string, e: { date: string; time: string }) {
  const [h, m] = e.time.split(':').map(Number);
  return daysBetween(start, e.date) + (h * 60 + m) / 1440 - 0.5;
}

function bpSection(w: Writer, d: ExportData) {
  const all = d.entries.bp;
  w.heading('Blood pressure and pulse');
  const taken = all.filter((e): e is BpEntry & { systolic: number; diastolic: number; pulse: number } =>
    e.status === 'taken' && e.systolic !== undefined && e.diastolic !== undefined && e.pulse !== undefined);
  if (!taken.length) {
    w.text(all.length ? 'No readings were taken in these days.' : 'Nothing logged in these days.', { color: GREY });
    if (all.length) missedReadings(w, all);
    return;
  }
  const bySession = (s: 'AM' | 'PM') => taken.filter((e) => e.session === s);
  const avgLine = (xs: typeof taken) =>
    xs.length
      ? `${round(avg(xs.map((e) => e.systolic)))}/${round(avg(xs.map((e) => e.diastolic)))} · pulse ${round(avg(xs.map((e) => e.pulse)))} (${plural(xs.length, 'reading')})`
      : 'No readings';
  const highest = taken.reduce((a, b) => (b.systolic > a.systolic ? b : a));
  const lowest = taken.reduce((a, b) => (b.systolic < a.systolic ? b : a));
  const afib = taken.filter((e) => e.afib).length;
  const ir = taken.filter((e) => e.ir).length;
  const fast = taken.filter((e) => e.pulse > 100).length;
  const rows: [string, string][] = [
    ['Average, all', avgLine(taken)],
    ['Average, morning (AM)', avgLine(bySession('AM'))],
    ['Average, evening (PM)', avgLine(bySession('PM'))],
    ['Highest top number', `${highest.systolic}/${highest.diastolic} on ${shortDate(highest.date)} ${highest.session}`],
    ['Lowest top number', `${lowest.systolic}/${lowest.diastolic} on ${shortDate(lowest.date)} ${lowest.session}`],
    ['Screen showed AFib', `${plural(afib, 'reading')} of ${taken.length}`],
    ['Irregular heartbeat (IR)', `${plural(ir, 'reading')} of ${taken.length}`],
    ['Pulse over 100', `${plural(fast, 'reading')} of ${taken.length}`],
  ];
  w.facts(rows);
  missedReadings(w, all);

  const days = daysBetween(d.start, d.end) + 1;
  lineChart(w, 'Blood pressure', [
    { label: 'Top number', points: taken.map((e) => ({ x: dayX(d.start, e), y: e.systolic })), color: BLUE, marker: 'circle' },
    { label: 'Bottom number', points: taken.map((e) => ({ x: dayX(d.start, e), y: e.diastolic })), color: INK, dash: [4, 3], marker: 'square' },
  ], days, d.start, 'mmHg');
  lineChart(w, 'Pulse', [
    { label: 'Cuff pulse', points: taken.map((e) => ({ x: dayX(d.start, e), y: e.pulse })), color: BLUE, marker: 'circle' },
    ...(all.some((e) => e.fingerPulse !== undefined)
      ? [{
          label: 'Finger monitor pulse',
          points: all.filter((e) => e.fingerPulse !== undefined).map((e) => ({ x: dayX(d.start, e), y: e.fingerPulse! })),
          color: INK, dash: [4, 3], marker: 'square' as const,
        }]
      : []),
  ], days, d.start, 'beats per minute');
}

function missedReadings(w: Writer, all: BpEntry[]) {
  const missed = (['hunting', 'forgot', 'skipped'] as const)
    .map((s) => [s, all.filter((e) => e.status === s).length] as const)
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${BP_STATUS_LABELS[s]} ${n}`);
  if (missed.length) w.facts([['No reading taken', listJoin(missed)]]);
}

function stoolSection(w: Writer, d: ExportData) {
  const all = d.entries.stool;
  w.heading('Bowel movements');
  if (!all.length) {
    w.text('Nothing logged in these days.', { color: GREY });
    return;
  }
  const days = daysBetween(d.start, d.end) + 1;
  const loose = all.filter((e) => e.bristol >= 6).length;
  const hard = all.filter((e) => e.bristol <= 2).length;
  w.facts([
    ['Total', `${plural(all.length, 'bowel movement')} (about ${(all.length / days).toFixed(1)} a day)`],
    ['Loose (type 6 or 7)', plural(loose, 'time')],
    ['Hard (type 1 or 2)', plural(hard, 'time')],
  ]);
  const counts = [1, 2, 3, 4, 5, 6, 7].map((t) => all.filter((e) => e.bristol === t).length);
  bristolBars(w, counts);

  const flagged = all.filter((e) => e.blood !== 'none' || e.color === 'black' || e.color === 'red');
  w.text('Blood, black, or red', { size: 11, bold: true, gap: 2 });
  if (!flagged.length) w.text('None logged.', { color: GREY, gap: 4 });
  for (const e of flagged) {
    const what: string[] = [];
    if (e.color === 'black' || e.color === 'red') what.push(e.color === 'black' ? 'black' : 'red or maroon');
    if (e.blood !== 'none') what.push(`blood: ${{ streaks: 'streaks on paper', mixed: 'mixed in', tar: 'black and sticky (tar)' }[e.blood]}`);
    w.text(`${shortDate(e.date)} ${entryWhen(e)}: ${stoolSummary(e)} · ${what.join(' · ')}`, { gap: 1 });
  }
}

function foodSection(w: Writer, d: ExportData) {
  const all = d.entries.food;
  w.heading('Food');
  if (!all.length) {
    w.text('Nothing logged in these days.', { color: GREY });
    return;
  }
  const tagRows: [string, string][] = FOOD_TAGS
    .map((t) => [t, all.filter((e) => e.tags.includes(t)).length] as const)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([t, n]) => [FOOD_TAG_LABELS[t], plural(n, 'time')]);
  w.facts([['Meals and snacks logged', String(all.length)], ...tagRows]);
}

function symptomSection(w: Writer, d: ExportData) {
  const all = d.entries.symptoms;
  w.heading('Symptoms');
  if (!all.length) {
    w.text('Nothing logged in these days.', { color: GREY });
    return;
  }
  const fineDays = new Set(all.filter((e) => e.feltFine).map((e) => e.date)).size;
  const symptomDays = new Set(all.filter((e) => e.items.length || e.other).map((e) => e.date)).size;
  w.facts([
    ['Check-ins', String(all.length)],
    ['Days feeling fine', String(fineDays)],
    ['Days with symptoms', String(symptomDays)],
  ]);
  const rank = (s: Severity) => SEVERITIES.indexOf(s);
  const rows = SYMPTOMS.map((name: SymptomName) => {
    const hits = all.flatMap((e) => e.items.filter((i) => i.name === name));
    if (!hits.length) return null;
    const worst = hits.reduce((a, b) => (rank(b.severity) > rank(a.severity) ? b : a)).severity;
    const by = SEVERITIES.map((s) => hits.filter((h) => h.severity === s).length);
    return [SYMPTOM_LABELS[name].label, String(hits.length), ...by.map(String), SEVERITY_LABELS[worst]];
  }).filter((r): r is string[] => r !== null);
  if (rows.length) {
    w.need(60);
    autoTable(w.doc, {
      startY: w.y,
      margin: { left: M, right: M },
      head: [['Symptom', 'Times', 'Mild', 'Moderate', 'Severe', 'Worst']],
      body: rows,
      theme: 'grid',
      styles: { font: 'helvetica', fontSize: 10, textColor: INK, lineColor: LIGHT, lineWidth: 0.5 },
      headStyles: { fillColor: [240, 238, 232], textColor: INK, fontStyle: 'bold' },
    });
    w.y = lastY(w.doc) + 10;
  }
  const others = all.filter((e) => e.other);
  if (others.length) {
    w.text('Other things he wrote', { size: 11, bold: true, gap: 2 });
    for (const e of others) w.text(`${shortDate(e.date)}: ${e.other}`, { gap: 1 });
  }
}

function waterSection(w: Writer, d: ExportData) {
  if (!d.water.length) return;
  w.heading('Water');
  const glasses = d.water.map((x) => x.glasses);
  w.facts([
    ['Average', `${avg(glasses).toFixed(1)} glasses a day (${plural(d.water.length, 'day')} logged)`],
    ['Fewest', `${Math.min(...glasses)} glasses`],
    ['Most', `${Math.max(...glasses)} glasses`],
  ]);
}

function lastY(doc: jsPDF): number {
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

// ---------------------------------------------------------------------------

export function toPdf(d: ExportData): Blob {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const title = d.name ? `Health check-in for ${d.name}` : 'Health check-in';
  doc.setProperties({ title: `${title}: ${rangeText(d)}`, creator: 'Health Check-in' });
  const w = new Writer(doc);

  w.text(title, { size: 22, bold: true, gap: 2 });
  w.text(`${rangeText(d)} (${plural(daysBetween(d.start, d.end) + 1, 'day')})`, { size: 13, gap: 2 });
  w.text(`Made on ${fullDate(d.madeOn)} from the log on the phone.`, { size: 10, color: GREY, gap: 6 });

  if (d.kinds.includes('bp')) bpSection(w, d);
  if (d.kinds.includes('stool')) stoolSection(w, d);
  if (d.kinds.includes('food')) foodSection(w, d);
  if (d.kinds.includes('symptoms')) symptomSection(w, d);
  if (d.kinds.includes('water')) waterSection(w, d);

  // Every entry, one table per kind.
  doc.addPage();
  w.y = M;
  w.text('All entries', { size: 18, bold: true, gap: 4 });
  for (const t of exportTables(d)) {
    if (!t.rows.length) continue;
    const cols = t.columns.filter((c) => c.pdf !== false);
    w.need(70);
    w.text(t.name, { size: 13, bold: true, gap: 4 });
    autoTable(doc, {
      startY: w.y,
      margin: { left: M, right: M, top: M, bottom: M },
      head: [cols.map((c) => c.header)],
      body: t.rows.map((r) => cols.map((c) => {
        const v = c.value(r);
        return v === null ? '' : String(v);
      })),
      theme: 'grid',
      styles: { font: 'helvetica', fontSize: 8, cellPadding: 3, textColor: INK, lineColor: LIGHT, lineWidth: 0.5, overflow: 'linebreak' },
      headStyles: { fillColor: [240, 238, 232], textColor: INK, fontStyle: 'bold' },
    });
    w.y = lastY(doc) + 16;
  }

  // Page numbers.
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...GREY);
    doc.text(`Page ${i} of ${pages}`, PAGE_W - M, PAGE_H - 24, { align: 'right' });
    doc.text(`${title} · ${rangeText(d)}`, M, PAGE_H - 24);
  }

  return doc.output('blob');
}
