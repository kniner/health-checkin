import { describe, expect, it } from 'vitest';
import { eveningReadingDue, isCheckable, missingDays, missingForDay } from './missing';
import type { BpEntry, SymptomEntry } from '../db/types';

const base = { id: 'x', time: '20:00', createdAt: '', updatedAt: '' };
const bp = (date: string, session: 'AM' | 'PM', status: BpEntry['status'] = 'taken'): BpEntry => ({
  ...base, date, session, status, systolic: 110, diastolic: 70, pulse: 70,
});
const sym = (date: string, feltFine = false): SymptomEntry => ({
  ...base, date, feltFine, items: feltFine ? [] : [{ name: 'tired', severity: 'mild' }],
});

const opts = { today: '2026-11-27', now: '14:00', trackingStart: '2026-11-01' };

describe('missing-day rules', () => {
  it('flags a past day with no PM reading', () => {
    const r = missingForDay('2026-11-26', { hasPmBp: false, hasSymptoms: true }, opts);
    expect(r).toEqual({ missing: true, missingPmBp: true, missingSymptoms: false });
  });

  it('flags a past day with no symptoms entry', () => {
    const r = missingForDay('2026-11-26', { hasPmBp: true, hasSymptoms: false }, opts);
    expect(r).toEqual({ missing: true, missingPmBp: false, missingSymptoms: true });
  });

  it('counts any PM status (hunting, forgot, skipped) and "I feel fine"', () => {
    for (const status of ['hunting', 'forgot', 'skipped'] as const) {
      const m = missingDays('2026-11-26', '2026-11-26', { bp: [bp('2026-11-26', 'PM', status)], symptoms: [sym('2026-11-26', true)] }, opts);
      expect(m.size).toBe(0);
    }
  });

  it('does not count an AM reading as the evening reading', () => {
    const m = missingDays('2026-11-26', '2026-11-26', { bp: [bp('2026-11-26', 'AM')], symptoms: [sym('2026-11-26')] }, opts);
    expect(m.get('2026-11-26')?.missingPmBp).toBe(true);
  });

  it('flags today only from 10 PM, and never future days or days before tracking started', () => {
    expect(isCheckable('2026-11-27', { ...opts, now: '21:59' })).toBe(false);
    expect(isCheckable('2026-11-27', { ...opts, now: '22:00' })).toBe(true);
    expect(isCheckable('2026-11-27', { ...opts, now: '23:59', eveningEndsAt: null })).toBe(false);
    expect(isCheckable('2026-11-28', opts)).toBe(false);
    expect(isCheckable('2026-10-31', opts)).toBe(false);
    expect(isCheckable('2026-11-01', opts)).toBe(true);
  });

  it('flags today once the evening is over, if a cutoff is set', () => {
    expect(isCheckable('2026-11-27', { ...opts, now: '21:59', eveningEndsAt: '22:00' })).toBe(false);
    expect(isCheckable('2026-11-27', { ...opts, now: '22:00', eveningEndsAt: '22:00' })).toBe(true);
  });

  it('counts missing days across a month', () => {
    const bps = ['2026-11-24', '2026-11-25', '2026-11-26'].map((d) => bp(d, 'PM'));
    const syms = ['2026-11-24', '2026-11-26'].map((d) => sym(d));
    const m = missingDays('2026-11-24', '2026-11-30', { bp: bps, symptoms: syms }, opts);
    // 11/25 has no symptoms. 11/27 is today, so not flagged. 11/28 to 11/30 are in the future.
    expect([...m.keys()]).toEqual(['2026-11-25']);
  });

  it('knows when the evening reading is still due', () => {
    expect(eveningReadingDue([bp('2026-11-27', 'AM')])).toBe(true);
    expect(eveningReadingDue([bp('2026-11-27', 'PM', 'forgot')])).toBe(false);
  });
});
