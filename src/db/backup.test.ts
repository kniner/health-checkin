import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { _resetDBForTests } from './db';
import {
  addEntry, entriesForDay, getSettings, getWater, saveDayReview, setWater, updateEntry, updateSettings,
} from './repo';
import {
  _resetBackupPrompt, afterSave, checkForUpdate, takeBackupPrompt,
  backupCount, backupDue, backupFile, backupFileName, daysAgo, makeBackup, markBackedUp, NotABackup, readBackup,
  restoreBackup,
} from './backup';

/** Start each test with an empty phone. */
async function freshPhone() {
  await _resetDBForTests();
  globalThis.indexedDB = new IDBFactory();
}
beforeEach(freshPhone);
afterEach(async () => { await _resetDBForTests(); });

async function logSomeDays() {
  await addEntry('bp', { date: '2026-11-26', time: '08:00', session: 'AM', status: 'taken', systolic: 128, diastolic: 80, pulse: 70, afib: false, ir: false, readings: 2 });
  await addEntry('bp', { date: '2026-11-26', time: '20:00', session: 'PM', status: 'forgot' });
  await addEntry('stool', { date: '2026-11-27', time: '09:00', bristol: 6, color: 'brown', blood: 'none', description: 'mushy' });
  await addEntry('food', { date: '2026-11-27', time: '12:00', meal: 'lunch', text: 'Soup', tags: ['dairy'] });
  await addEntry('symptoms', { date: '2026-11-27', time: '20:00', items: [{ name: 'dizzy', severity: 'mild' }], feltFine: false });
  await setWater('2026-11-27', 6);
  await saveDayReview({ date: '2026-11-26', rating: 'okay', confirmed: true });
  await updateSettings({ rememberedEmail: 'me@example.com', name: 'Pat' });
}

describe('backup', () => {
  it('moves everything to a new phone', async () => {
    await logSomeDays();
    const { file, backup } = await backupFile(new Date('2026-11-27T15:00:00'));
    expect(file.name).toBe('Health check-in backup 11-27-2026.json');
    expect(backupCount(backup)).toBe(5);
    const text = await file.text();

    await freshPhone();
    expect((await entriesForDay('2026-11-27')).food).toEqual([]);

    const read = readBackup(text);
    expect(read).toMatchObject({ skipped: 0, first: '2026-11-26', last: '2026-11-27' });
    expect(await restoreBackup(read.backup)).toEqual({ added: 5, updated: 0 });

    const day = await entriesForDay('2026-11-27');
    expect(day.food[0]).toEqual(backup.food[0]);
    expect(day.stool[0].description).toBe('mushy');
    expect((await entriesForDay('2026-11-26')).bp.map((e) => e.status)).toEqual(['taken', 'forgot']);
    expect(await getWater('2026-11-27')).toBe(6);
    expect(await getSettings()).toMatchObject({ rememberedEmail: 'me@example.com', name: 'Pat' });
  });

  it('never deletes, and keeps whichever copy of an entry was changed last', async () => {
    await logSomeDays();
    const old = await makeBackup();
    const [lunch] = (await entriesForDay('2026-11-27')).food;
    await new Promise((r) => setTimeout(r, 5));
    await updateEntry('food', lunch.id, { ...lunch, text: 'Soup and bread' });
    await addEntry('food', { date: '2026-11-27', time: '18:00', meal: 'dinner', text: 'Fish', tags: [] });
    await setWater('2026-11-27', 8);

    // Loading the older backup changes nothing.
    expect(await restoreBackup(old)).toEqual({ added: 0, updated: 0 });
    const food = (await entriesForDay('2026-11-27')).food.map((e) => e.text);
    expect(food).toEqual(['Soup and bread', 'Fish']);
    expect(await getWater('2026-11-27')).toBe(8);

    // A newer copy of an entry replaces the older one.
    const newer = await makeBackup();
    const i = newer.food.findIndex((e) => e.id === lunch.id);
    newer.food[i] = { ...newer.food[i], text: 'Tomato soup', updatedAt: '2099-01-01T00:00:00.000Z' };
    expect(await restoreBackup(newer)).toEqual({ added: 0, updated: 1 });
    expect((await entriesForDay('2026-11-27')).food[0].text).toBe('Tomato soup');
  });

  it('turns away files that are not backups', () => {
    expect(() => readBackup('Date,Time,Type,Details')).toThrow(NotABackup);
    expect(() => readBackup('{"hello": 1}')).toThrow(NotABackup);
    expect(() => readBackup('[]')).toThrow(NotABackup);
    expect(() => readBackup('{"app":"health-checkin","version":99}')).toThrow('newer version');
  });

  it('leaves out damaged rows and fields the app does not know', async () => {
    const base = { createdAt: '2026-11-27T12:00:00.000Z', updatedAt: '2026-11-27T12:00:00.000Z' };
    const text = JSON.stringify({
      app: 'health-checkin',
      version: 1,
      bp: [{ ...base, id: 'b1', date: '2026-11-27', time: '08:00', session: 'AM', status: 'taken', systolic: 999, diastolic: 80, pulse: 70 }],
      stool: [{ ...base, id: 's1', date: '2026-11-27', time: '09:00', bristol: 4, color: 'brown', blood: 'none', sneaky: 'x' }, { id: 's2' }],
      food: 'nonsense',
      water: [{ date: '2026-11-27', glasses: 4 }, { date: 'soon', glasses: 2 }],
      dayReview: [{ date: '2026-11-27', confirmed: true, rating: 'great' }],
    });
    const read = readBackup(text);
    expect(read.skipped).toBe(4); // bp, s2, the bad water day, and the bad rating
    expect(read.backup.bp).toEqual([]);
    expect(read.backup.stool).toHaveLength(1);
    expect(read.backup.stool[0]).not.toHaveProperty('sneaky');
    expect(read.backup.food).toEqual([]);
    expect(read.backup.water).toEqual([{ date: '2026-11-27', glasses: 4 }]);
    expect(await restoreBackup(read.backup)).toEqual({ added: 1, updated: 0 });
  });

  it('names files and remembers when the last one was saved', async () => {
    expect(backupFileName('2026-01-05')).toBe('Health check-in backup 01-05-2026.json');
    await markBackedUp(new Date('2026-11-27T15:00:00'));
    expect((await getSettings()).lastBackupAt).toBe(new Date('2026-11-27T15:00:00').toISOString());
  });
});

describe('backup reminder', () => {
  const at = (d: string) => new Date(`${d}T10:00:00`).toISOString();

  it('asks for the first backup the day after he starts logging', () => {
    expect(backupDue(undefined, undefined, '2026-11-27')).toBe(false);
    expect(backupDue(undefined, '2026-11-27', '2026-11-27')).toBe(false);
    expect(backupDue(undefined, '2026-11-26', '2026-11-27')).toBe(true);
  });

  it('asks again three days after the last backup', () => {
    expect(backupDue(at('2026-11-25'), '2026-10-01', '2026-11-27')).toBe(false);
    expect(backupDue(at('2026-11-24'), '2026-10-01', '2026-11-27')).toBe(true);
  });

  it('says how long ago', () => {
    expect(daysAgo(at('2026-11-27'), '2026-11-27')).toBe('today');
    expect(daysAgo(at('2026-11-26'), '2026-11-27')).toBe('yesterday');
    expect(daysAgo(at('2026-11-15'), '2026-11-27')).toBe('12 days ago');
  });
});

describe('backup after an update', () => {
  beforeEach(_resetBackupPrompt);

  it('a new install is not asked', async () => {
    expect(await checkForUpdate('build-1')).toBe(false);
    await addEntry('food', { date: '2026-11-27', time: '12:00', meal: 'lunch', text: 'Soup', tags: [] });
    await afterSave();
    expect(takeBackupPrompt()).toBe(false);
    expect((await getSettings()).appBuild).toBe('build-1');
  });

  it('after an update, only the first save asks', async () => {
    await checkForUpdate('build-1');
    await addEntry('food', { date: '2026-11-27', time: '12:00', meal: 'lunch', text: 'Soup', tags: [] });
    expect(await checkForUpdate('build-1')).toBe(false); // same version opened again

    expect(await checkForUpdate('build-2')).toBe(true);
    expect(takeBackupPrompt()).toBe(false); // nothing saved yet
    await afterSave();
    expect(takeBackupPrompt()).toBe(true);
    expect(takeBackupPrompt()).toBe(false); // shown once
    await afterSave();
    expect(takeBackupPrompt()).toBe(false);
  });

  it('counts as an update when an older version, without this check, left a log', async () => {
    await addEntry('food', { date: '2026-11-27', time: '12:00', meal: 'lunch', text: 'Soup', tags: [] });
    expect(await checkForUpdate('build-2')).toBe(true);
  });

  it('a backup saved before the next log means no question', async () => {
    await checkForUpdate('build-1');
    await addEntry('food', { date: '2026-11-27', time: '12:00', meal: 'lunch', text: 'Soup', tags: [] });
    await checkForUpdate('build-2');
    await markBackedUp();
    await afterSave();
    expect(takeBackupPrompt()).toBe(false);
  });
});
