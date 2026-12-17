import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { _resetDBForTests } from './db';
import {
  addEntry, changeWater, deleteEntry, entriesForDay, firstEntryDate, getDayReview, getEntry,
  getSettings, getWater, mergeByTime, onDataChange, saveDayReview, setWater, updateEntry,
  updateSettings, ValidationError,
} from './repo';
import type { EntryInput } from './types';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory(); // fresh, empty database for each test
});
afterEach(async () => {
  await _resetDBForTests();
});

const reading: EntryInput<'bp'> = {
  date: '2026-11-27', time: '09:30', session: 'AM', status: 'taken',
  systolic: 95, diastolic: 74, pulse: 80, afib: true, ir: true, readings: 2,
};

describe('repo', () => {
  it('adds, reads, updates, and deletes an entry', async () => {
    const saved = await addEntry('bp', reading);
    expect(saved.id).toBeTruthy();
    expect(saved.createdAt).toBe(saved.updatedAt);
    expect(await getEntry('bp', saved.id)).toEqual(saved);

    await new Promise((r) => setTimeout(r, 2));
    const changed = await updateEntry('bp', saved.id, { ...reading, pulse: 82 });
    expect(changed.pulse).toBe(82);
    expect(changed.createdAt).toBe(saved.createdAt);
    expect(changed.updatedAt > saved.updatedAt).toBe(true);

    await deleteEntry('bp', saved.id);
    expect(await getEntry('bp', saved.id)).toBeUndefined();
  });

  it('refuses bad entries with plain-word errors', async () => {
    await expect(addEntry('stool', {
      date: '2026-11-27', time: '08:10', bristol: 8 as never, color: 'brown', blood: 'none',
    })).rejects.toBeInstanceOf(ValidationError);
    try {
      await addEntry('bp', { ...reading, systolic: undefined });
    } catch (e) {
      expect((e as ValidationError).errors.systolic).toBe('Enter the top number.');
    }
  });

  it('lists a day in time order across kinds', async () => {
    await addEntry('food', { date: '2026-11-27', time: '12:15', meal: 'lunch', text: 'Turkey sandwich', tags: [] });
    await addEntry('bp', reading);
    await addEntry('stool', { date: '2026-11-27', time: '08:10', bristol: 5, color: 'brown', blood: 'none' });
    await addEntry('stool', { date: '2026-11-26', time: '08:10', bristol: 7, color: 'brown', blood: 'none' });
    const day = await entriesForDay('2026-11-27');
    expect(mergeByTime(day).map((e) => e.kind)).toEqual(['stool', 'bp', 'food']);
    expect(await firstEntryDate()).toBe('2026-11-26');
  });

  it('counts water and never goes below zero', async () => {
    expect(await getWater('2026-11-27')).toBe(0);
    await Promise.all([1, 2, 3].map(() => changeWater('2026-11-27', 1)));
    expect(await getWater('2026-11-27')).toBe(3);
    await setWater('2026-11-27', 1);
    expect(await changeWater('2026-11-27', -1)).toBe(0);
    expect(await changeWater('2026-11-27', -1)).toBe(0);
  });

  it('saves the day review and settings', async () => {
    await saveDayReview({ date: '2026-11-27', rating: 'okay', confirmed: true });
    expect(await getDayReview('2026-11-27')).toEqual({ date: '2026-11-27', rating: 'okay', confirmed: true });
    expect(await getSettings()).toEqual({});
    await updateSettings({ rememberedEmail: 'me@example.com' });
    expect(await getSettings()).toEqual({ rememberedEmail: 'me@example.com' });
    await updateSettings({ rememberedEmail: undefined });
    expect(await getSettings()).toEqual({});
  });

  it('tells screens when data changes', async () => {
    let calls = 0;
    const off = onDataChange(() => calls++);
    await changeWater('2026-11-27', 1);
    off();
    await changeWater('2026-11-27', 1);
    expect(calls).toBe(1);
  });
});
