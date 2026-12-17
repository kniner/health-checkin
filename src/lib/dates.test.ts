import { describe, expect, it } from 'vitest';
import {
  addDays, dateRange, dayTitle, daysBetween, formatTime, fullDate, isISODate, isTime24, longDate,
  monthGrid, relativeDay, sessionForTime, shortDate, toISODate, toTime24,
} from './dates';

describe('dates', () => {
  it('uses local time, not UTC, for late-evening dates', () => {
    // 11:35 PM local on Nov 27 is still Nov 27, whatever the time zone.
    const late = new Date(2026, 10, 27, 23, 35);
    expect(toISODate(late)).toBe('2026-11-27');
    expect(toTime24(late)).toBe('23:35');
  });

  it('formats short, full, title, and long dates like the mockups', () => {
    expect(shortDate('2026-11-27')).toBe('Fri 11/27');
    expect(fullDate('2026-11-27')).toBe('11/27/2026');
    expect(fullDate('2026-03-05')).toBe('03/05/2026');
    expect(dayTitle('2026-11-26')).toBe('Thursday 11/26');
    expect(longDate('2026-11-27')).toBe('Friday, November 27');
  });

  it('formats times as 12-hour', () => {
    expect(formatTime('09:30')).toBe('9:30 AM');
    expect(formatTime('00:05')).toBe('12:05 AM');
    expect(formatTime('12:15')).toBe('12:15 PM');
    expect(formatTime('23:35')).toBe('11:35 PM');
  });

  it('picks the session from the time', () => {
    expect(sessionForTime('09:41')).toBe('AM');
    expect(sessionForTime('11:59')).toBe('AM');
    expect(sessionForTime('12:00')).toBe('PM');
    expect(sessionForTime('23:35')).toBe('PM');
  });

  it('adds days across months, years, and daylight saving changes', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09'); // US DST starts
    expect(addDays('2026-11-01', 1)).toBe('2026-11-02'); // US DST ends
    expect(daysBetween('2026-11-01', '2026-11-30')).toBe(29);
    expect(dateRange('2026-11-29', '2026-12-02')).toEqual([
      '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02',
    ]);
  });

  it('validates dates and times', () => {
    expect(isISODate('2026-11-27')).toBe(true);
    expect(isISODate('2026-02-30')).toBe(false);
    expect(isISODate('11/27/2026')).toBe(false);
    expect(isTime24('23:59')).toBe(true);
    expect(isTime24('24:00')).toBe(false);
    expect(isTime24('9:30')).toBe(false);
  });

  it('labels today and yesterday', () => {
    expect(relativeDay('2026-11-27', '2026-11-27')).toBe('Today');
    expect(relativeDay('2026-11-26', '2026-11-27')).toBe('Yesterday');
    expect(relativeDay('2026-11-25', '2026-11-27')).toBeNull();
  });

  it('builds a Sunday-first month grid', () => {
    const weeks = monthGrid(2026, 10); // November 2026 starts on a Sunday
    expect(weeks[0][0]).toBe('2026-11-01');
    expect(weeks).toHaveLength(5);
    expect(weeks[4]).toEqual(['2026-11-29', '2026-11-30', null, null, null, null, null]);
    const dec = monthGrid(2026, 11); // December 2026 starts on a Tuesday
    expect(dec[0].slice(0, 3)).toEqual([null, null, '2026-12-01']);
  });
});
