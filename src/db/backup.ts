// Backup: one file with everything he has logged, and a way to load it back,
// on this phone or a new one. Loading only adds and updates; it never deletes.

import { getDB } from './db';
import { firstEntryDate, getSettings, notifyDataChange, updateSettings } from './repo';
import {
  ENTRY_KINDS, NAME_MAX,
  type DayReview, type EntryKind, type EntryKinds, type Settings, type WaterDay,
} from './types';
import { validateEntry, validateGlasses } from './validate';
import { addDays, daysBetween, isISODate, toISODate, type ISODate } from '../lib/dates';

export const BACKUP_APP = 'health-checkin';
export const BACKUP_VERSION = 1;

/** How often Home reminds him to save a backup. */
export const BACKUP_EVERY_DAYS = 3;

export interface Backup {
  app: typeof BACKUP_APP;
  version: number;
  savedAt: string;
  bp: EntryKinds['bp'][];
  stool: EntryKinds['stool'][];
  food: EntryKinds['food'][];
  symptoms: EntryKinds['symptoms'][];
  water: WaterDay[];
  dayReview: DayReview[];
  settings: Pick<Settings, 'rememberedEmail' | 'name'>;
}

export async function makeBackup(now = new Date()): Promise<Backup> {
  const db = await getDB();
  const [bp, stool, food, symptoms, water, dayReview, settings] = await Promise.all([
    db.getAll('bp'), db.getAll('stool'), db.getAll('food'), db.getAll('symptoms'),
    db.getAll('water'), db.getAll('dayReview'), getSettings(),
  ]);
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    savedAt: now.toISOString(),
    bp, stool, food, symptoms, water, dayReview,
    settings: {
      ...(settings.rememberedEmail ? { rememberedEmail: settings.rememberedEmail } : {}),
      ...(settings.name ? { name: settings.name } : {}),
    },
  };
}

export function backupCount(b: Pick<Backup, EntryKind>): number {
  return ENTRY_KINDS.reduce((n, k) => n + b[k].length, 0);
}

/** "Health check-in backup 12-17-2026.json" */
export function backupFileName(savedOn: ISODate): string {
  const [y, m, d] = savedOn.split('-');
  return `Health check-in backup ${m}-${d}-${y}.json`;
}

export async function backupFile(now = new Date()): Promise<{ file: File; backup: Backup }> {
  const backup = await makeBackup(now);
  const file = new File([JSON.stringify(backup, null, 1)], backupFileName(toISODate(now)), { type: 'application/json' });
  return { file, backup };
}

/** Remember when a backup was last saved, for the reminder on Home. */
export function markBackedUp(now = new Date()): Promise<Settings> {
  return updateSettings({ lastBackupAt: now.toISOString(), backupAfterUpdate: undefined });
}

// ---------------------------------------------------------------------------
// After an update
// ---------------------------------------------------------------------------

/**
 * Run when the app starts. If this is a new version of the app and he already
 * has a log, remember to ask for a backup after the next thing he saves. A
 * brand-new install has nothing to back up, so it isn't asked.
 */
export async function checkForUpdate(build: string = __APP_BUILD__): Promise<boolean> {
  const settings = await getSettings();
  if (settings.appBuild === build) return false;
  // No build stored: either a new install, or the version before this check existed.
  const updated = settings.appBuild !== undefined || (await firstEntryDate()) !== undefined;
  await updateSettings({ appBuild: build, ...(updated ? { backupAfterUpdate: true } : {}) });
  return updated;
}

let promptPending = false;

/** Run after each save. The first save after an update asks for a backup. */
export async function afterSave(): Promise<void> {
  if (!(await getSettings()).backupAfterUpdate) return;
  await updateSettings({ backupAfterUpdate: undefined }); // ask only once
  promptPending = true;
}

/**
 * Take the waiting "Save a backup?" question, if any. The app asks on the screen
 * after the save, so it never lands on top of a box the entry screen is showing.
 */
export function takeBackupPrompt(): boolean {
  const pending = promptPending;
  promptPending = false;
  return pending;
}

/** For tests. */
export function _resetBackupPrompt(): void {
  promptPending = false;
}

// ---------------------------------------------------------------------------
// Reading a backup back in
// ---------------------------------------------------------------------------

export class NotABackup extends Error {}

export interface ReadBackup {
  backup: Backup;
  /** Rows that were damaged and will be left out. */
  skipped: number;
  /** First and last day with an entry, for the "Load this backup?" question. */
  first?: ISODate;
  last?: ISODate;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Check a backup file and keep only rows that are sound. Throws NotABackup for any other file. */
export function readBackup(text: string): ReadBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new NotABackup();
  }
  if (!isObj(raw) || raw.app !== BACKUP_APP || typeof raw.version !== 'number') throw new NotABackup();
  if (raw.version > BACKUP_VERSION) throw new NotABackup('This backup was made by a newer version of the app.');

  let skipped = 0;
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

  // Each entry goes through the same checks as saving in the app, and only the
  // checked fields are kept, so a damaged or edited file can't store junk.
  const entries = <K extends EntryKind>(kind: K): EntryKinds[K][] => {
    const out: EntryKinds[K][] = [];
    for (const row of list(raw[kind])) {
      if (isObj(row) && typeof row.id === 'string' && row.id && typeof row.createdAt === 'string' && typeof row.updatedAt === 'string') {
        const { id, createdAt, updatedAt, ...input } = row;
        const checked = validateEntry(kind, input);
        if (checked.ok) {
          out.push({ ...checked.value, id, createdAt, updatedAt } as EntryKinds[K]);
          continue;
        }
      }
      skipped++;
    }
    return out;
  };

  const water = list(raw.water).filter((row): row is WaterDay => {
    const ok = isObj(row) && isISODate(row.date) && validateGlasses(row.glasses);
    if (!ok) skipped++;
    return ok;
  });
  const dayReview = list(raw.dayReview).filter((row): row is DayReview => {
    const ok = isObj(row) && isISODate(row.date) && typeof row.confirmed === 'boolean'
      && (row.rating === undefined || ['good', 'okay', 'rough'].includes(row.rating as string));
    if (!ok) skipped++;
    return ok;
  });
  const rawSettings = isObj(raw.settings) ? raw.settings : {};
  const settings: Backup['settings'] = {
    ...(typeof rawSettings.rememberedEmail === 'string' ? { rememberedEmail: rawSettings.rememberedEmail } : {}),
    ...(typeof rawSettings.name === 'string' && rawSettings.name.trim()
      ? { name: rawSettings.name.trim().slice(0, NAME_MAX) } : {}),
  };

  const backup: Backup = {
    app: BACKUP_APP,
    version: raw.version,
    savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : '',
    bp: entries('bp'), stool: entries('stool'), food: entries('food'), symptoms: entries('symptoms'),
    water, dayReview, settings,
  };
  const dates = [...ENTRY_KINDS.flatMap((k) => backup[k].map((e) => e.date)), ...water.map((w) => w.date)].sort();
  return { backup, skipped, first: dates[0], last: dates[dates.length - 1] };
}

export interface RestoreResult {
  added: number;
  updated: number;
}

/**
 * Add what's in the backup to this phone. Nothing here is deleted. When the same
 * entry is on both, the one changed most recently wins. A day's water count or
 * day rating already on this phone is kept.
 */
export async function restoreBackup(b: Backup): Promise<RestoreResult> {
  const db = await getDB();
  const tx = db.transaction(['bp', 'stool', 'food', 'symptoms', 'water', 'dayReview'] as const, 'readwrite');
  let added = 0;
  let updated = 0;
  for (const kind of ENTRY_KINDS) {
    const store = tx.objectStore(kind);
    for (const entry of b[kind]) {
      const have = await store.get(entry.id);
      if (!have) { await store.put(entry as never); added++; }
      else if (entry.updatedAt > have.updatedAt) { await store.put(entry as never); updated++; }
    }
  }
  const water = tx.objectStore('water');
  for (const w of b.water) if (!(await water.get(w.date))) await water.put(w);
  const reviews = tx.objectStore('dayReview');
  for (const r of b.dayReview) if (!(await reviews.get(r.date))) await reviews.put(r);
  await tx.done;

  const have = await getSettings();
  const patch: Partial<Settings> = {};
  if (b.settings.rememberedEmail && !have.rememberedEmail) patch.rememberedEmail = b.settings.rememberedEmail;
  if (b.settings.name && !have.name) patch.name = b.settings.name;
  if (Object.keys(patch).length) await updateSettings(patch);
  notifyDataChange();
  return { added, updated };
}

// ---------------------------------------------------------------------------
// Reminder
// ---------------------------------------------------------------------------

/**
 * Whether Home should remind him to save a backup: every BACKUP_EVERY_DAYS days,
 * or, if he has never saved one, from the day after he starts logging.
 */
export function backupDue(lastBackupAt: string | undefined, firstEntry: ISODate | undefined, today: ISODate): boolean {
  if (!firstEntry) return false;
  if (!lastBackupAt) return firstEntry <= addDays(today, -1);
  const last = toISODate(new Date(lastBackupAt));
  return daysBetween(last, today) >= BACKUP_EVERY_DAYS;
}

/** "Today", "Yesterday", or "12 days ago". */
export function daysAgo(lastBackupAt: string, today: ISODate): string {
  const n = daysBetween(toISODate(new Date(lastBackupAt)), today);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
}
