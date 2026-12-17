// IndexedDB storage. All data stays on the phone.

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  BpEntry, DayReview, FoodEntry, Settings, StoolEntry, SymptomEntry, WaterDay,
} from './types';

export const DB_NAME = 'health-checkin';
export const DB_VERSION = 1;

export interface CheckinDB extends DBSchema {
  bp: { key: string; value: BpEntry; indexes: { date: string } };
  stool: { key: string; value: StoolEntry; indexes: { date: string } };
  food: { key: string; value: FoodEntry; indexes: { date: string } };
  symptoms: { key: string; value: SymptomEntry; indexes: { date: string } };
  water: { key: string; value: WaterDay };
  dayReview: { key: string; value: DayReview };
  settings: { key: 'settings'; value: Settings & { key: 'settings' } };
}

let dbPromise: Promise<IDBPDatabase<CheckinDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<CheckinDB>> {
  if (!dbPromise) {
    dbPromise = openDB<CheckinDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          for (const store of ['bp', 'stool', 'food', 'symptoms'] as const) {
            db.createObjectStore(store, { keyPath: 'id' }).createIndex('date', 'date');
          }
          db.createObjectStore('water', { keyPath: 'date' });
          db.createObjectStore('dayReview', { keyPath: 'date' });
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      },
      blocked() {
        // An old copy of the app is open in another tab. It will close on reload.
      },
      terminated() {
        dbPromise = null;
      },
    });
  }
  return dbPromise;
}

/** Ask the browser not to clear our data when space runs low. Best effort. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

/** For tests: close and forget the connection. */
export async function _resetDBForTests(): Promise<void> {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
}
