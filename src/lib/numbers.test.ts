import { describe, expect, it } from 'vitest';
import type { BpEntry, DayEntries, FoodEntry, FoodTag, StoolEntry } from '../db/types';
import { addDays } from './dates';
import { compareLabel, findPatterns, summarizeRange } from './numbers';

const base = { createdAt: '', updatedAt: '' };
let n = 0;
const bp = (date: string, session: 'AM' | 'PM', systolic: number, diastolic: number, pulse: number, afib = false): BpEntry => ({
  ...base, id: `b${n++}`, date, time: session === 'AM' ? '08:00' : '20:00', session, status: 'taken', systolic, diastolic, pulse, afib, ir: false,
});
const stool = (date: string, bristol: StoolEntry['bristol'], time = '09:00'): StoolEntry => ({
  ...base, id: `s${n++}`, date, time, bristol, color: 'brown', blood: 'none',
});
const meal = (date: string, tags: FoodTag[], time = '12:00'): FoodEntry => ({
  ...base, id: `f${n++}`, date, time, meal: 'lunch', text: 'x', tags,
});
const log = (p: Partial<DayEntries>): DayEntries => ({ bp: [], stool: [], food: [], symptoms: [], ...p });
const text = (parts: (string | { strong: string })[]) => parts.map((p) => (typeof p === 'string' ? p : p.strong)).join('');

describe('the cards', () => {
  it('averages readings in the range, counts fast pulses, and skips missed readings', () => {
    const s = summarizeRange(log({
      bp: [
        bp('2026-11-20', 'AM', 150, 90, 120), // before the range
        bp('2026-11-21', 'AM', 100, 60, 70),
        bp('2026-11-21', 'PM', 110, 70, 104),
        { ...base, id: 'x', date: '2026-11-22', time: '20:00', session: 'PM', status: 'forgot' },
      ],
    }), '2026-11-21', '2026-11-27', '2026-11-27');
    expect(s.bp).toMatchObject({ count: 2, avgSys: 105, avgDia: 65 });
    expect(s.pulse).toMatchObject({ count: 2, avg: 87, over100: 1 });
    expect(summarizeRange(log({}), '2026-11-21', '2026-11-27', '2026-11-27').bp).toBeNull();
  });

  it("shows each day's loosest type and whether today was the best day", () => {
    const s = summarizeRange(log({
      stool: [stool('2026-11-21', 7), stool('2026-11-21', 4), stool('2026-11-23', 6), stool('2026-11-27', 5)],
    }), '2026-11-21', '2026-11-27', '2026-11-27');
    expect(s.stool.days.map((d) => d.loosest)).toEqual([7, null, 6, null, null, null, 5]);
    expect(s.stool).toMatchObject({ watery: 1, logged: 3, today: { loosest: 5, best: true } });

    const tie = summarizeRange(log({ stool: [stool('2026-11-26', 5), stool('2026-11-27', 5)] }), '2026-11-21', '2026-11-27', '2026-11-27');
    expect(tie.stool.today).toEqual({ loosest: 5, best: false });
  });
});

describe('patterns', () => {
  it('needs at least 5 in each group', () => {
    expect(compareLabel([1, 2, 3, 4], [5, 6, 7, 8, 9])).toBe('early');
    expect(compareLabel([60, 62, 61, 63, 64], [90, 92, 91, 93, 95])).toBe('likely');
    expect(compareLabel([60, 70, 65, 75, 62], [61, 71, 66, 74, 63])).toBe('none');
  });

  it('finds a faster pulse with AFib and labels it honestly', () => {
    const days = Array.from({ length: 12 }, (_, i) => addDays('2026-11-01', i));
    const readings = days.flatMap((d, i) => [
      bp(d, 'AM', 120, 75, 64 + (i % 4), false),
      bp(d, 'PM', 121, 76, 84 + (i % 5), true),
    ]);
    const [first, ...rest] = findPatterns(log({ bp: readings }));
    expect(first.key).toBe('afib');
    expect(first.label).toBe('likely');
    expect(text(first.text)).toBe("Your pulse runs higher when the cuff shows AFib: 86 on average, compared with 66 when it doesn't.");
    expect(first.note).toBe('Based on 12 AFib readings and 12 without');
    const ampm = rest.find((p) => p.key === 'ampm')!;
    expect(ampm.label).not.toBe('early');
    expect(ampm.note).toBe('Based on 12 morning and 12 evening readings');
  });

  it('is too early with little data, and says how much there is', () => {
    const patterns = findPatterns(log({ bp: [bp('2026-11-27', 'AM', 120, 70, 70, true)], food: [meal('2026-11-27', [])] }));
    expect(patterns.map((p) => p.label)).toEqual(['early', 'early', 'early']);
    expect(patterns.find((p) => p.key === 'food')!.note).toBe('1 meal logged so far');
    expect(patterns.find((p) => p.key === 'afib')!.note).toBe('Based on 1 AFib reading and 0 without so far');
  });

  it('checks foods against loose stools in the next 24 hours, after 2 weeks of meals', () => {
    const days = Array.from({ length: 20 }, (_, i) => addDays('2026-11-01', i));
    const food: FoodEntry[] = [];
    const stools: StoolEntry[] = [];
    days.forEach((d, i) => {
      const dairy = i % 2 === 0;
      food.push(meal(d, dairy ? ['dairy'] : ['caffeine']));
      // Loose stool the morning after every dairy day; normal otherwise.
      stools.push(stool(addDays(d, 1), dairy ? 7 : 4, '08:00'));
    });
    const p = findPatterns(log({ food, stool: stools })).find((x) => x.key === 'food')!;
    expect(p.label).toBe('likely');
    expect(text(p.text)).toBe('Loose stools came more often in the day after dairy meals: 10 of 10 times (100%), compared with 0% after other meals.');
    expect(p.note).toBe('Based on 20 meals and the 24 hours after each');

    // Same meals, loose stools spread evenly: nothing stands out.
    const even = days.map((d, i) => stool(addDays(d, 1), i % 4 < 2 ? 7 : 4, '08:00'));
    const q = findPatterns(log({ food, stool: even })).find((x) => x.key === 'food')!;
    expect(q.label).toBe('none');
    expect(text(q.text)).toBe('No food stood out before loose stools.');
  });

  it('a loose stool more than 24 hours later does not count', () => {
    const days = Array.from({ length: 14 }, (_, i) => addDays('2026-11-01', i * 3));
    const food = days.map((d, i) => meal(d, i % 2 ? ['spicy'] : []));
    const stools = days.map((d) => stool(addDays(d, 2), 7));
    const p = findPatterns(log({ food, stool: stools })).find((x) => x.key === 'food')!;
    expect(p.label).toBe('none');
  });
});
