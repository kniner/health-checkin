// Pick a day (mockups/DayPicker.html): a month calendar. Days with something
// missing are orange with a dot, today is blue, and future days can't be picked.

import { useEffect, useState } from 'preact/hooks';
import { BackLink, Screen } from '../components/ui';
import { ChevronLeft, ChevronRight } from '../components/icons';
import { useNow, useTrackingStart } from '../hooks';
import { allEntriesInRange, onDataChange } from '../db/repo';
import { dayTitle, isISODate, monthDay, monthGrid, monthTitle, parseISODate, toISODate, type ISODate } from '../lib/dates';
import { missingDays } from '../lib/missing';
import { href } from '../router';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "2026-11" for a date. */
const monthKey = (date: ISODate) => date.slice(0, 7);

export function DayPicker({ query }: { query: URLSearchParams }) {
  const { today, time } = useNow();
  const trackingStart = useTrackingStart();
  const from = query.get('date');
  const fromDate = from && isISODate(from) && from <= today ? from : today;
  const [month, setMonth] = useState(() => monthKey(fromDate));

  const [year, m] = month.split('-').map(Number);
  const first = toISODate(new Date(year, m - 1, 1));
  const last = toISODate(new Date(year, m, 0));
  const earliestMonth = monthKey(trackingStart ?? today);
  const canGoBack = month > earliestMonth;
  const canGoForward = month < monthKey(today);

  const missing = useMissingInMonth(first, last, today, time, trackingStart);
  const missingCount = missing ? missing.size : 0;
  const monthName = monthTitle(year, m - 1).split(' ')[0];

  const step = (delta: number) => {
    const d = new Date(year, m - 1 + delta, 1);
    setMonth(monthKey(toISODate(d)));
  };

  return (
    <Screen>
      <BackLink to={href(`/day/${fromDate}`)} label="My day" />
      <div class="screen-title">
        <h1>Pick a day</h1>
        <div class="screen-title__lead">Tap any day to see or change what you logged.</div>
      </div>

      <div class="day-stepper">
        <button type="button" class="day-stepper__btn" aria-label="Previous month" disabled={!canGoBack} onClick={() => step(-1)}>
          <ChevronLeft size={24} color={canGoBack ? 'var(--text)' : 'var(--disabled-text)'} />
        </button>
        <div class="day-stepper__date" aria-live="polite" style={{ textAlign: 'center' }}>{monthTitle(year, m - 1)}</div>
        <button type="button" class="day-stepper__btn" aria-label="Next month" disabled={!canGoForward} onClick={() => step(1)}>
          <ChevronRight size={24} color={canGoForward ? 'var(--text)' : 'var(--disabled-text)'} />
        </button>
      </div>

      <div class="calendar">
        <div class="calendar__weekdays" aria-hidden="true">
          {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
        </div>
        <div class="calendar__grid">
          {monthGrid(year, m - 1).flat().map((date, i) => {
            if (!date) return <span key={`blank-${i}`} />;
            const day = parseISODate(date).getDate();
            if (date > today) {
              return <span key={date} class="cal-day cal-day--future" aria-hidden="true">{day}</span>;
            }
            if (date === today) {
              return (
                <a key={date} class="cal-day cal-day--today" href={href(`/day/${date}`)} aria-label={`${dayTitle(date)}, today`}>
                  {day}
                </a>
              );
            }
            const isMissing = missing?.has(date);
            return (
              <a
                key={date}
                class={isMissing ? 'cal-day cal-day--missing' : 'cal-day'}
                href={href(`/day/${date}`)}
                aria-label={isMissing ? `${monthDay(date)}, something missing` : monthDay(date)}
              >
                {day}
                {isMissing && <span class="cal-day__dot" aria-hidden="true" />}
              </a>
            );
          })}
        </div>
      </div>

      <div class="legend">
        <div class="legend__row">
          <span class="legend__swatch legend__swatch--missing" aria-hidden="true" />
          Something is missing that day (a blood pressure reading or symptom check-in)
        </div>
        <div class="legend__row">
          <span class="legend__swatch legend__swatch--today" aria-hidden="true" />
          Today
        </div>
      </div>

      {missing && (
        missingCount > 0 ? (
          <div class="missing-count" role="status">
            <strong>{missingCount === 1 ? '1 day' : `${missingCount} days`}</strong> in {monthName}{' '}
            {missingCount === 1 ? 'has' : 'have'} something missing. Tap an orange day to fill it in.
          </div>
        ) : (
          <div class="missing-count missing-count--ok" role="status">Nothing is missing in {monthName}.</div>
        )
      )}

      <a class="btn btn--primary btn--today" href={href(`/day/${today}`)}>Go to today</a>
    </Screen>
  );
}

/** The days in a month that are missing something, kept up to date. null while loading. */
function useMissingInMonth(
  first: ISODate, last: ISODate, today: ISODate, now: string, trackingStart: ISODate | null | undefined,
) {
  const [missing, setMissing] = useState<Map<ISODate, unknown> | null>(null);
  useEffect(() => {
    if (trackingStart === undefined) return;
    let live = true;
    const load = () =>
      allEntriesInRange(first, last).then((entries) => {
        if (!live) return;
        // With nothing logged at all, nothing counts as missing yet.
        setMissing(missingDays(first, last, entries, { today, now, trackingStart: trackingStart ?? today }));
      });
    load();
    const off = onDataChange(load);
    return () => { live = false; off(); };
  }, [first, last, today, now, trackingStart]);
  return missing;
}
