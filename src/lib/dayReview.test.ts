import { describe, expect, it } from 'vitest';
import { summarizeDay } from './dayReview';
import type { BpEntry, DayEntries, StoolEntry, SymptomEntry } from '../db/types';

const base = { id: 'x', createdAt: '', updatedAt: '' };
const bp = (date: string, session: 'AM' | 'PM', status: BpEntry['status'] = 'taken'): BpEntry => ({
  ...base, date, time: session === 'AM' ? '09:30' : '20:00', session, status, systolic: 95, diastolic: 74, pulse: 80,
});
const stool = (date: string, bristol: StoolEntry['bristol']): StoolEntry => ({
  ...base, date, time: '08:10', bristol, color: 'brown', blood: 'none',
});
const sym = (date: string): SymptomEntry => ({
  ...base, date, time: '14:40', feltFine: false,
  items: [{ name: 'palpitations', severity: 'moderate' }, { name: 'cramps', severity: 'mild' }],
});
const day = (p: Partial<DayEntries>): DayEntries => ({ bp: [], stool: [], food: [], symptoms: [], ...p });
const opts = { today: '2026-11-27', now: '14:40', trackingStart: '2026-11-01' };

describe('My day summary', () => {
  it('matches the DailyReview mockup for today', () => {
    const s = summarizeDay('2026-11-27', day({
      bp: [bp('2026-11-27', 'AM')],
      stool: [stool('2026-11-27', 5)],
      food: [{ ...base, date: '2026-11-27', time: '12:15', meal: 'lunch', text: 'Turkey sandwich', tags: [] }],
      symptoms: [sym('2026-11-27')],
    }), 5, opts);
    expect(s.tiles.map((t) => `${t.value} ${t.label}${t.warn ? ' !' : ''}`)).toEqual([
      '1 of 2 blood pressure readings !',
      '1 bowel movement',
      '1 meal logged',
      '2 symptoms',
      '5 glasses of water',
      '0 Type 7s',
    ]);
    expect(s.banners).toEqual([
      { kind: 'bp', title: 'Evening blood pressure', body: 'Not done yet', action: 'Do it now' },
    ]);
  });

  it('matches the DailyReviewMissing mockup for yesterday', () => {
    const s = summarizeDay('2026-11-26', day({
      bp: [bp('2026-11-26', 'AM'), bp('2026-11-26', 'PM')],
      stool: [stool('2026-11-26', 7), stool('2026-11-26', 6)],
    }), 4, opts);
    expect(s.tiles.map((t) => `${t.value} ${t.label}${t.warn ? ' !' : ''}`)).toEqual([
      '2 of 2 blood pressure readings',
      '2 bowel movements',
      '0 meals logged',
      '– symptom check-in !',
      '4 glasses of water',
      '1 Type 7s',
    ]);
    expect(s.banners.map((b) => b.title)).toEqual(['How you felt']);
  });

  it('does not nag about today before noon, or about today\'s symptoms before 10 PM', () => {
    const s = summarizeDay('2026-11-27', day({}), 0, { ...opts, now: '09:00' });
    expect(s.banners).toEqual([]);
    expect(s.tiles.some((t) => t.warn)).toBe(false);
    expect(summarizeDay('2026-11-27', day({}), 0, { ...opts, now: '21:59' }).banners.map((b) => b.kind)).toEqual(['bp']);
  });

  it('asks about today\'s symptoms from 10 PM', () => {
    const s = summarizeDay('2026-11-27', day({ bp: [bp('2026-11-27', 'PM')] }), 0, { ...opts, now: '22:00' });
    expect(s.banners).toEqual([{
      kind: 'symptoms', title: 'How you felt', body: 'No symptom check-in today. "I feel fine" counts too.', action: 'Add now',
    }]);
  });

  it('counts a "Forgot" evening as done, but not as a reading', () => {
    const s = summarizeDay('2026-11-26', day({ bp: [bp('2026-11-26', 'PM', 'forgot')], symptoms: [sym('2026-11-26')] }), 0, opts);
    expect(s.banners).toEqual([]);
    expect(s.tiles[0].value).toBe('0 of 2');
  });

  it('does not flag days before he started logging', () => {
    const s = summarizeDay('2026-10-15', day({}), 0, opts);
    expect(s.banners).toEqual([]);
  });
});
