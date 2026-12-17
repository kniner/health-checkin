import { describe, expect, it } from 'vitest';
import { bpStatusLine, todayRow } from './home';
import type { BpEntry } from '../db/types';

const base = { id: 'x', date: '2026-11-27', createdAt: '', updatedAt: '' };
const bp = (session: 'AM' | 'PM', status: BpEntry['status'] = 'taken'): BpEntry => ({
  ...base, time: session === 'AM' ? '09:30' : '20:00', session, status, systolic: 95, diastolic: 74, pulse: 80,
});

describe('Home wording', () => {
  it('says which blood pressure reading is due', () => {
    expect(bpStatusLine([], '08:00')).toBe('Morning reading not done yet');
    expect(bpStatusLine([bp('AM')], '09:45')).toBe('Morning reading done');
    expect(bpStatusLine([bp('AM')], '14:40')).toBe('Evening reading not done yet');
    expect(bpStatusLine([], '14:40')).toBe('Evening reading not done yet');
    expect(bpStatusLine([bp('AM'), bp('PM', 'forgot')], '21:00')).toBe('Both readings done today');
    expect(bpStatusLine([bp('PM')], '21:00')).toBe('Evening reading done');
  });

  it('formats "Today so far" rows like the mockup', () => {
    expect(todayRow({ kind: 'bp', entry: bp('AM') })).toEqual({ label: '9:30 AM · Blood pressure', value: '95/74 · 80' });
    expect(todayRow({ kind: 'bp', entry: bp('PM', 'skipped') }).value).toBe('Skipped');
    expect(todayRow({ kind: 'stool', entry: { ...base, time: '08:10', bristol: 5, color: 'brown', blood: 'none' } }))
      .toEqual({ label: '8:10 AM · Bowel movement', value: 'Type 5' });
    expect(todayRow({ kind: 'food', entry: { ...base, time: '12:15', meal: 'lunch', text: 'Turkey sandwich, chips, coffee', tags: [] } }))
      .toEqual({ label: '12:15 PM · Lunch', value: 'Turkey sandwich' });
    expect(todayRow({
      kind: 'symptoms',
      entry: { ...base, time: '14:40', feltFine: false, items: [{ name: 'cramps', severity: 'mild' }, { name: 'bloated', severity: 'mild' }] },
    })).toEqual({ label: '2:40 PM · Symptoms', value: '2 symptoms' });
  });
});
