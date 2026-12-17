// Hooks shared by screens that show a whole day.

import { useEffect, useState } from 'preact/hooks';
import { entriesForDay, firstEntryDate, getDayReview, getSettings, getWater, onDataChange } from './db/repo';
import { backupDue } from './db/backup';
import type { DayEntries, DayReview } from './db/types';
import { nowTime, todayISO, type ISODate, type Time24 } from './lib/dates';

/**
 * Today's date and the time, kept current. An installed app can sit open
 * overnight, so this re-checks when the app comes back on screen and every minute.
 */
export function useNow(): { today: ISODate; time: Time24 } {
  const read = () => ({ today: todayISO(), time: nowTime() });
  const [now, setNow] = useState(read);
  useEffect(() => {
    const update = () => setNow((prev) => {
      const next = read();
      return next.today === prev.today && next.time === prev.time ? prev : next;
    });
    const timer = setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
    };
  }, []);
  return now;
}

export interface DayData {
  entries: DayEntries;
  water: number;
}

/** Everything logged on a date, reloaded whenever something is saved. null while loading. */
export function useDayData(date: ISODate): DayData | null {
  const [data, setData] = useState<DayData | null>(null);
  useEffect(() => {
    let live = true;
    const load = () =>
      Promise.all([entriesForDay(date), getWater(date)]).then(([entries, water]) => {
        if (live) setData({ entries, water });
      });
    setData(null);
    load();
    const off = onDataChange(load);
    return () => { live = false; off(); };
  }, [date]);
  return data;
}

/** Keep a value loaded from storage up to date as things are saved. undefined while loading. */
function useStored<T>(load: () => Promise<T>, deps: unknown[]): T | undefined {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    let live = true;
    const run = () => load().then((v) => { if (live) setValue(() => v); });
    setValue(undefined);
    run();
    const off = onDataChange(run);
    return () => { live = false; off(); };
  }, deps);
  return value;
}

/**
 * The first day he logged anything. Days before it are never flagged as missing.
 * null when nothing is logged yet; undefined while loading.
 */
export function useTrackingStart(): ISODate | null | undefined {
  return useStored(async () => (await firstEntryDate()) ?? null, []);
}

/** Whether Home should show the backup reminder, and when the last backup was. */
export function useBackupReminder(today: ISODate): { due: boolean; lastBackupAt?: string } | undefined {
  return useStored(async () => {
    const [settings, first] = await Promise.all([getSettings(), firstEntryDate()]);
    return { due: backupDue(settings.lastBackupAt, first, today), lastBackupAt: settings.lastBackupAt };
  }, [today]);
}

/** The Good/Okay/Rough rating and "Day looks right" for a date. null if none yet. */
export function useDayReview(date: ISODate): DayReview | null | undefined {
  return useStored(async () => (await getDayReview(date)) ?? null, [date]);
}

/** The name Home greets him by. null when none is set yet; undefined while loading. */
export function useName(): string | null | undefined {
  return useStored(async () => (await getSettings()).name ?? null, []);
}
