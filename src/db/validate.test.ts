import { describe, expect, it } from 'vitest';
import { validateEmail, validateEntry } from './validate';

const when = { date: '2026-11-27', time: '14:30' };

describe('validate', () => {
  it('requires the three numbers only when a reading was taken', () => {
    expect(validateEntry('bp', { ...when, session: 'PM', status: 'forgot' }).ok).toBe(true);
    const r = validateEntry('bp', { ...when, session: 'PM', status: 'taken' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['diastolic', 'pulse', 'systolic']);
  });

  it('catches typos in blood pressure numbers', () => {
    const r = validateEntry('bp', { ...when, session: 'PM', status: 'taken', systolic: 950, diastolic: 74, pulse: 80 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.systolic).toBe('The top number looks off. Check it and try again.');
    const swapped = validateEntry('bp', { ...when, session: 'PM', status: 'taken', systolic: 74, diastolic: 95, pulse: 80 });
    expect(swapped.ok).toBe(false);
  });

  it('keeps finger monitor fields optional and drops blank notes', () => {
    const r = validateEntry('bp', {
      ...when, session: 'PM', status: 'taken', systolic: 95, diastolic: 74, pulse: 80, pi: 0.3, notes: '   ',
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.pi).toBe(0.3);
      expect('notes' in r.value).toBe(false);
      expect('o2' in r.value).toBe(false);
    }
  });

  it('enforces Bristol types 1 to 7', () => {
    for (const bristol of [0, 8, 4.5, '4']) {
      expect(validateEntry('stool', { ...when, bristol, color: 'brown', blood: 'none' }).ok).toBe(false);
    }
    expect(validateEntry('stool', { ...when, bristol: 7, color: 'red', blood: 'tar' }).ok).toBe(true);
  });

  it('needs food text and keeps tags in screen order without repeats', () => {
    expect(validateEntry('food', { ...when, meal: 'lunch', text: '  ', tags: [] }).ok).toBe(false);
    const r = validateEntry('food', { ...when, meal: 'lunch', text: 'Coffee', tags: ['caffeine', 'dairy', 'caffeine'] });
    expect(r.ok && r.value.tags).toEqual(['dairy', 'caffeine']);
  });

  it('checks symptoms: severity needed, "feel fine" means none checked', () => {
    expect(validateEntry('symptoms', { ...when, items: [], feltFine: true }).ok).toBe(true);
    expect(validateEntry('symptoms', { ...when, items: [], feltFine: false }).ok).toBe(false);
    expect(validateEntry('symptoms', { ...when, items: [], other: 'Headache', feltFine: false }).ok).toBe(true);
    expect(validateEntry('symptoms', { ...when, items: [{ name: 'cramps', severity: 'mild' }], feltFine: true }).ok).toBe(false);
    const noSeverity = validateEntry('symptoms', { ...when, items: [{ name: 'cramps' }], feltFine: false });
    expect(!noSeverity.ok && noSeverity.errors['severity.cramps']).toBe('Pick how bad it is.');
  });

  it('checks email addresses', () => {
    expect(validateEmail('dr.smith@clinic.org')).toBe(true);
    expect(validateEmail('not an email')).toBe(false);
  });
});
