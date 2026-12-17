import { describe, expect, it } from 'vitest';
import {
  bpDetail, bpSummary, entryWhen, foodDetail, listJoin, stoolSummary, symptomCount, symptomSummary,
} from './summary';
import type { BpEntry, FoodEntry, StoolEntry, SymptomEntry } from '../db/types';

const base = { id: 'x', date: '2026-11-27', time: '09:30', createdAt: '', updatedAt: '' };

describe('summaries', () => {
  it('joins lists with the Oxford comma', () => {
    expect(listJoin(['a'])).toBe('a');
    expect(listJoin(['a', 'b'])).toBe('a and b');
    expect(listJoin(['a', 'b', 'c'])).toBe('a, b, and c');
  });

  it('describes blood pressure like the mockups', () => {
    const bp: BpEntry = { ...base, session: 'AM', status: 'taken', systolic: 95, diastolic: 74, pulse: 80, afib: true, ir: true };
    expect(entryWhen(bp)).toBe('9:30 AM');
    expect(bpSummary(bp)).toBe('95/74 · pulse 80');
    expect(bpDetail(bp)).toBe('95/74 · pulse 80 · AFib yes · IR yes');
    expect(bpSummary({ ...base, session: 'PM', status: 'forgot' })).toBe('Forgot');
  });

  it('describes stool, using his words when he gave them', () => {
    const s: StoolEntry = { ...base, bristol: 5, color: 'brown', blood: 'none' };
    expect(stoolSummary(s)).toBe('Type 5 · soft blobs');
    expect(stoolSummary({ ...s, bristol: 7, description: 'very loose, water-like' })).toBe('Type 7 · very loose, water-like');
    expect(entryWhen({ ...s, timeLabel: 'Morning' })).toBe('Morning');
  });

  it('describes food with tags', () => {
    const f: FoodEntry = { ...base, meal: 'lunch', text: 'Turkey sandwich, chips, coffee', tags: ['caffeine'] };
    expect(foodDetail(f)).toBe('Turkey sandwich, chips, coffee · caffeine');
  });

  it('describes symptoms', () => {
    const s: SymptomEntry = {
      ...base, feltFine: false,
      items: [{ name: 'palpitations', severity: 'moderate' }, { name: 'cramps', severity: 'mild' }],
    };
    expect(symptomSummary(s)).toBe('Heart racing (moderate), stomach cramps (mild)');
    expect(symptomCount(s)).toBe('2 symptoms');
    expect(symptomSummary({ ...s, items: [{ name: 'tired', severity: 'mild' }] })).toBe('Very tired (mild)');
    expect(symptomSummary({ ...s, items: [], other: 'headache' })).toBe('Headache');
    expect(symptomSummary({ ...s, items: [], feltFine: true })).toBe('Feeling fine');
  });
});
