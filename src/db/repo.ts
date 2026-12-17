// Everything the screens need to read and write. Screens never touch IndexedDB
// directly; they call these functions and listen for changes with onDataChange.

import { getDB } from './db';
import {
  ENTRY_KINDS,
  type AnyEntry, type DayEntries, type DayReview, type EntryInput, type EntryKind, type EntryKinds,
  type Settings, type WaterDay,
} from './types';
import { validateEntry, validateGlasses, type FieldErrors } from './validate';
import type { ISODate } from '../lib/dates';

export class ValidationError extends Error {
  constructor(public errors: FieldErrors) {
    super('Entry is not valid: ' + Object.keys(errors).join(', '));
  }
}

// --- change notifications --------------------------------------------------

type Listener = () => void;
const listeners = new Set<Listener>();

/** Call fn after any save, change, or delete. Returns an unsubscribe function. */
export function onDataChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  for (const fn of listeners) fn();
}

/** For changes made outside this file (loading a backup). */
export const notifyDataChange = notify;

// --- entries ---------------------------------------------------------------

const newId = () => crypto.randomUUID();
const stamp = () => new Date().toISOString();

type Sortable = { date: string; time: string; createdAt?: string };
/** By date, then time, then the order they were saved in. */
const byTime = (a: Sortable, b: Sortable) =>
  a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '');

export async function addEntry<K extends EntryKind>(kind: K, input: EntryInput<K>): Promise<EntryKinds[K]> {
  const result = validateEntry(kind, input);
  if (!result.ok) throw new ValidationError(result.errors);
  const now = stamp();
  const entry = { ...result.value, id: newId(), createdAt: now, updatedAt: now } as EntryKinds[K];
  const db = await getDB();
  await db.put(kind, entry as never);
  notify();
  return entry;
}

/** Replace an entry's fields. id and createdAt are kept. */
export async function updateEntry<K extends EntryKind>(
  kind: K,
  id: string,
  input: EntryInput<K>,
): Promise<EntryKinds[K]> {
  const db = await getDB();
  const existing = await db.get(kind, id);
  if (!existing) throw new Error(`No ${kind} entry with id ${id}`);
  const result = validateEntry(kind, input);
  if (!result.ok) throw new ValidationError(result.errors);
  const entry = {
    ...result.value,
    id,
    createdAt: existing.createdAt,
    updatedAt: stamp(),
  } as EntryKinds[K];
  await db.put(kind, entry as never);
  notify();
  return entry;
}

export async function deleteEntry(kind: EntryKind, id: string): Promise<void> {
  const db = await getDB();
  await db.delete(kind, id);
  notify();
}

export async function getEntry<K extends EntryKind>(kind: K, id: string): Promise<EntryKinds[K] | undefined> {
  const db = await getDB();
  return (await db.get(kind, id)) as EntryKinds[K] | undefined;
}

/** Entries of one kind from start to end (inclusive), oldest first. */
export async function entriesInRange<K extends EntryKind>(
  kind: K,
  start: ISODate,
  end: ISODate,
): Promise<EntryKinds[K][]> {
  const db = await getDB();
  const rows = (await db.getAllFromIndex(kind, 'date', IDBKeyRange.bound(start, end))) as EntryKinds[K][];
  return rows.sort(byTime);
}

/** All four kinds for a date range, each oldest first. */
export async function allEntriesInRange(start: ISODate, end: ISODate): Promise<DayEntries> {
  const [bp, stool, food, symptoms] = await Promise.all(
    ENTRY_KINDS.map((k) => entriesInRange(k, start, end)),
  );
  return { bp, stool, food, symptoms } as DayEntries;
}

export function entriesForDay(date: ISODate): Promise<DayEntries> {
  return allEntriesInRange(date, date);
}

/** Every entry of the day in one list, in time order, for "Today so far" and "My day". */
export function mergeByTime(day: DayEntries): AnyEntry[] {
  const all: AnyEntry[] = [
    ...day.bp.map((entry) => ({ kind: 'bp' as const, entry })),
    ...day.stool.map((entry) => ({ kind: 'stool' as const, entry })),
    ...day.food.map((entry) => ({ kind: 'food' as const, entry })),
    ...day.symptoms.map((entry) => ({ kind: 'symptoms' as const, entry })),
  ];
  return all.sort((a, b) => byTime(a.entry, b.entry));
}

/** The earliest date with any entry, or undefined if nothing is logged yet. */
export async function firstEntryDate(): Promise<ISODate | undefined> {
  const db = await getDB();
  let first: ISODate | undefined;
  for (const kind of ENTRY_KINDS) {
    const cursor = await db.transaction(kind).store.index('date').openCursor();
    const d = cursor?.value.date;
    if (d && (!first || d < first)) first = d;
  }
  return first;
}

// --- water -------------------------------------------------------------------

export async function getWater(date: ISODate): Promise<number> {
  const db = await getDB();
  return (await db.get('water', date))?.glasses ?? 0;
}

export async function setWater(date: ISODate, glasses: number): Promise<number> {
  if (!validateGlasses(glasses)) throw new ValidationError({ glasses: 'That number of glasses looks off.' });
  const db = await getDB();
  if (glasses === 0) await db.delete('water', date);
  else await db.put('water', { date, glasses });
  notify();
  return glasses;
}

/** Add or remove glasses. Never goes below 0. Done in one transaction so fast taps all count. */
export async function changeWater(date: ISODate, delta: number): Promise<number> {
  const db = await getDB();
  const tx = db.transaction('water', 'readwrite');
  const current = (await tx.store.get(date))?.glasses ?? 0;
  const next = Math.max(0, Math.min(40, current + delta));
  if (next === 0) await tx.store.delete(date);
  else await tx.store.put({ date, glasses: next });
  await tx.done;
  notify();
  return next;
}

export async function waterInRange(start: ISODate, end: ISODate): Promise<WaterDay[]> {
  const db = await getDB();
  return db.getAll('water', IDBKeyRange.bound(start, end));
}

// --- day review ----------------------------------------------------------------

export async function getDayReview(date: ISODate): Promise<DayReview | undefined> {
  const db = await getDB();
  return db.get('dayReview', date);
}

export async function saveDayReview(review: DayReview): Promise<void> {
  const db = await getDB();
  await db.put('dayReview', review);
  notify();
}

export async function dayReviewsInRange(start: ISODate, end: ISODate): Promise<DayReview[]> {
  const db = await getDB();
  return db.getAll('dayReview', IDBKeyRange.bound(start, end));
}

// --- settings --------------------------------------------------------------------

export async function getSettings(): Promise<Settings> {
  const db = await getDB();
  const row = await db.get('settings', 'settings');
  if (!row) return {};
  const { key: _key, ...settings } = row;
  return settings;
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const db = await getDB();
  const tx = db.transaction('settings', 'readwrite');
  const current = (await tx.store.get('settings')) ?? { key: 'settings' as const };
  const next = { ...current, ...patch, key: 'settings' as const };
  for (const k of Object.keys(next) as (keyof typeof next)[]) if (next[k] === undefined) delete next[k];
  await tx.store.put(next);
  await tx.done;
  notify();
  const { key: _key, ...settings } = next;
  return settings;
}
