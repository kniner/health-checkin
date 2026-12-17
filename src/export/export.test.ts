import { beforeEach, describe, expect, it } from 'vitest';
import readXlsxFile from 'read-excel-file/universal';
import type { BpEntry, FoodEntry, StoolEntry, SymptomEntry } from '../db/types';
import { addEntry, setWater } from '../db/repo';
import { _resetDBForTests } from '../db/db';
import { entryCount, fileBaseName, loadExportData, rangeText, type ExportData } from './data';
import { csvCell, toCsv } from './csv';
import { toXlsx } from './xlsx';
import { toPdf } from './pdf';
import { bpColumns, exportTables } from './tables';
import { buildFiles, NothingToSend } from './share';
import { rangeFor } from '../screens/SendData';

/** The PDF is uncompressed, so its text can be found in the raw bytes. */
const pdfText = async (b: Blob) => new TextDecoder('latin1').decode(await b.arrayBuffer());

const base = { createdAt: '2026-11-27T12:00:00.000Z', updatedAt: '2026-11-27T12:00:00.000Z' };

const bp: BpEntry[] = [
  { ...base, id: 'b1', date: '2026-11-26', time: '08:10', session: 'AM', status: 'taken', systolic: 128, diastolic: 82, pulse: 72, afib: false, ir: false, readings: 2 },
  { ...base, id: 'b2', date: '2026-11-26', time: '20:30', session: 'PM', status: 'taken', systolic: 141, diastolic: 88, pulse: 104, afib: true, ir: true, readings: 'many', fingerPulse: 101, o2: 96, pi: 0.3, notes: 'After walk, felt "off"' },
  { ...base, id: 'b3', date: '2026-11-27', time: '08:00', session: 'AM', status: 'hunting' },
];
const stool: StoolEntry[] = [
  { ...base, id: 's1', date: '2026-11-26', time: '09:00', bristol: 4, color: 'brown', blood: 'none' },
  { ...base, id: 's2', date: '2026-11-27', time: '10:00', bristol: 7, color: 'red', blood: 'mixed', description: 'watery, urgent' },
];
const food: FoodEntry[] = [
  { ...base, id: 'f1', date: '2026-11-26', time: '12:30', meal: 'lunch', text: 'Turkey sandwich, chips', tags: ['greasy', 'caffeine'] },
];
const symptoms: SymptomEntry[] = [
  { ...base, id: 'y1', date: '2026-11-26', time: '21:00', items: [{ name: 'palpitations', severity: 'moderate' }, { name: 'cramps', severity: 'mild' }], other: 'Cold feet', feltFine: false },
  { ...base, id: 'y2', date: '2026-11-27', time: '21:00', items: [], feltFine: true },
];

const data: ExportData = {
  start: '2026-11-01',
  end: '2026-11-30',
  kinds: ['bp', 'stool', 'food', 'symptoms', 'water'],
  entries: { bp, stool, food, symptoms },
  water: [{ date: '2026-11-26', glasses: 5 }, { date: '2026-11-27', glasses: 1 }],
  reviews: [],
  madeOn: '2026-11-30',
};

describe('names and ranges', () => {
  it('describes the range and names files without slashes', () => {
    expect(rangeText(data)).toBe('11/01/2026 to 11/30/2026');
    expect(rangeText({ start: '2026-11-05', end: '2026-11-05' })).toBe('11/05/2026');
    expect(fileBaseName(data)).toBe('Health check-in 11-01-2026 to 11-30-2026');
    expect(entryCount(data)).toBe(8);
  });

  it('works out "Last 30 days" and "Last 3 months"', () => {
    expect(rangeFor('30', '2026-12-17')).toEqual(['2026-11-18', '2026-12-17']);
    expect(rangeFor('90', '2026-12-17')).toEqual(['2026-09-18', '2026-12-17']);
    // 5/31 back three months is 2/28, so the range starts 3/1.
    expect(rangeFor('90', '2026-05-31')).toEqual(['2026-03-01', '2026-05-31']);
    expect(rangeFor('90', '2026-02-15')).toEqual(['2025-11-16', '2026-02-15']);
  });
});

describe('tables', () => {
  it('has one table per chosen kind plus water', () => {
    expect(exportTables(data).map((t) => t.name)).toEqual(['Blood pressure', 'Bowel movements', 'Food', 'Symptoms', 'Water']);
    expect(exportTables({ ...data, kinds: ['food', 'water'] }).map((t) => t.name)).toEqual(['Food', 'Water']);
    expect(exportTables({ ...data, kinds: ['food'] }).map((t) => t.name)).toEqual(['Food']);
  });

  it('only shows Retries when some reading has it', () => {
    expect(bpColumns(bp).some((c) => c.header === 'Retries')).toBe(false);
    expect(bpColumns([{ ...bp[0], retries: 2 }]).some((c) => c.header === 'Retries')).toBe(true);
  });
});

describe('CSV', () => {
  it('quotes values with commas, quotes, or line breaks', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a, b')).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });

  it('lists every entry in time order, then water', () => {
    const csv = toCsv(data);
    expect(csv.startsWith('\uFEFFDate,Time,Type,Details\r\n')).toBe(true);
    const lines = csv.slice(1).trim().split('\r\n');
    expect(lines).toHaveLength(1 + 8 + 2);
    expect(lines[1]).toBe('11/26/2026,8:10 AM,Blood pressure (AM),128/82 · pulse 72 · AFib no · IR no · readings 2');
    expect(lines[2]).toBe('11/26/2026,9:00 AM,Bowel movement,Type 4 · smooth and soft (normal) · brown · blood: none');
    expect(lines).toContain('11/26/2026,12:30 PM,Lunch,"Turkey sandwich, chips · greasy or fried, caffeine"');
    expect(lines).toContain('11/26/2026,9:00 PM,Symptoms,"Heart racing (moderate), stomach cramps (mild), cold feet"');
    expect(lines.some((l) => l.includes('notes: After walk, felt ""off"""'))).toBe(true);
    expect(lines[lines.length - 1]).toBe('11/27/2026,,Water,1 glass');
  });
});

describe('Excel', () => {
  it('has one tab per kind with real dates', async () => {
    const blob = await toXlsx(data);
    const sheets = await readXlsxFile(blob);
    expect(sheets.map((s) => s.sheet)).toEqual(['Blood pressure', 'Bowel movements', 'Food', 'Symptoms', 'Water']);

    const bpSheet = sheets[0].data;
    expect(bpSheet[0].slice(0, 7)).toEqual(['Date', 'Time', 'Session', 'Status', 'Top number', 'Bottom number', 'Pulse']);
    expect(bpSheet).toHaveLength(4);
    expect(bpSheet[1][0]).toBeInstanceOf(Date);
    expect((bpSheet[1][0] as Date).toISOString().slice(0, 10)).toBe('2026-11-26');
    expect(bpSheet[2].slice(2, 10)).toEqual(['PM', 'Taken', 141, 88, 104, 'Yes', 'Yes', 'Many']);
    expect(bpSheet[3][3]).toBe('Hunting');

    const sym = sheets[3].data;
    const racing = sym[0].indexOf('Heart racing');
    expect(sym[1][racing]).toBe('Moderate');
    expect(sym[2][sym[0].indexOf('Felt fine')]).toBe('Yes');

    expect(sheets[4].data[1]).toEqual([expect.any(Date), 5]);
  });
});

describe('PDF', () => {
  it('builds a PDF with the summary and every entry', async () => {
    const blob = toPdf(data);
    const text = await pdfText(blob);
    expect(text.startsWith('%PDF-')).toBe(true);
    for (const s of ['Health check-in', 'Blood pressure and pulse', 'Bowel movements', 'All entries', 'Turkey sandwich, chips', 'Page 1 of']) {
      expect(text).toContain(s.replace(/\(/g, '\\(').replace(/\)/g, '\\)'));
    }
  });

  it('puts his name in the title when he typed one', async () => {
    expect(await pdfText(toPdf({ ...data, name: 'Pat' }))).toContain('Health check-in for Pat');
  });

  it('copes with kinds that have nothing logged', async () => {
    const empty = { ...data, entries: { bp: [], stool: [], food: [], symptoms: [symptoms[1]] }, water: [] };
    const text = await pdfText(toPdf(empty));
    expect(text).toContain('Nothing logged in these days.');
  });
});

describe('building files from the log', () => {
  beforeEach(async () => { await _resetDBForTests(); });

  it('loads only the chosen kinds and days', async () => {
    await addEntry('food', { date: '2026-11-10', time: '12:00', meal: 'lunch', text: 'Soup', tags: [] });
    await addEntry('food', { date: '2026-10-10', time: '12:00', meal: 'lunch', text: 'Too early', tags: [] });
    await addEntry('stool', { date: '2026-11-10', time: '09:00', bristol: 4, color: 'brown', blood: 'none' });
    await setWater('2026-11-10', 3);
    const d = await loadExportData('2026-11-01', '2026-11-30', ['food', 'water'], '2026-11-30');
    expect(d.entries.food.map((e) => e.text)).toEqual(['Soup']);
    expect(d.entries.stool).toEqual([]);
    expect(d.water).toEqual([{ date: '2026-11-10', glasses: 3 }]);
    // Water left unchecked: none in the files.
    const noWater = await loadExportData('2026-11-01', '2026-11-30', ['food'], '2026-11-30');
    expect(noWater.water).toEqual([]);
    expect(toCsv(noWater)).not.toContain('Water');
  });

  it('makes the chosen files, named for the range', async () => {
    await addEntry('food', { date: '2026-11-10', time: '12:00', meal: 'lunch', text: 'Soup', tags: [] });
    const files = await buildFiles({ start: '2026-11-01', end: '2026-11-30', kinds: ['food'], types: ['pdf', 'csv'], today: '2026-11-30' });
    expect(files.map((f) => f.name)).toEqual(['Health check-in 11-01-2026 to 11-30-2026.pdf', 'Health check-in 11-01-2026 to 11-30-2026.csv']);
    expect(files[0].type).toBe('application/pdf');
  });

  it('can send water on its own', async () => {
    await setWater('2026-11-10', 3);
    const files = await buildFiles({ start: '2026-11-01', end: '2026-11-30', kinds: ['water'], types: ['csv'], today: '2026-11-30' });
    expect(await files[0].text()).toContain('11/10/2026,,Water,3 glasses');
  });

  it('says so when there is nothing to send', async () => {
    await setWater('2026-11-10', 3);
    await expect(buildFiles({ start: '2026-11-01', end: '2026-11-30', kinds: ['bp'], types: ['csv'], today: '2026-11-30' }))
      .rejects.toBeInstanceOf(NothingToSend);
  });
});
