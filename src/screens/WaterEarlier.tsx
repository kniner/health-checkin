// Water on another day (mockups/WaterEarlier.html). Starts on yesterday and can
// step back, but not forward past yesterday: today's count is on Home.

import { useState } from 'preact/hooks';
import { Screen } from '../components/ui';
import { ChevronLeft, ChevronRight } from '../components/icons';
import { useDayData, useNow } from '../hooks';
import { changeWater } from '../db/repo';
import { addDays, isISODate, shortDate } from '../lib/dates';
import { backPath } from '../components/entry';
import { href } from '../router';

export function WaterEarlier({ query }: { query: URLSearchParams }) {
  const { today } = useNow();
  const latest = addDays(today, -1);
  const q = query.get('date');
  const [date, setDate] = useState(q && isISODate(q) && q <= latest ? q : latest);
  const data = useDayData(date);
  const glasses = data?.water ?? 0;
  const back = backPath(query);

  return (
    <Screen>
      <h1 class="page-title-sm">Water on another day</h1>

      <div class="day-stepper">
        <button type="button" class="day-stepper__btn" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}>
          <ChevronLeft size={24} color="var(--text)" />
        </button>
        <div class="day-stepper__day" aria-live="polite">
          <span class="day-stepper__date">{shortDate(date)}</span>
          {date === latest && <span class="day-stepper__rel">Yesterday</span>}
        </div>
        <button
          type="button"
          class="day-stepper__btn"
          aria-label="Next day"
          disabled={date >= latest}
          onClick={() => setDate(addDays(date, 1))}
        >
          <ChevronRight size={24} color={date >= latest ? 'var(--disabled-text)' : 'var(--text)'} />
        </button>
      </div>

      <section class="water-earlier" aria-labelledby="water-earlier-title">
        <div class="water-earlier__note" id="water-earlier-title">Changing an earlier day</div>
        <div class="water-earlier__row">
          <button
            type="button"
            class="water__btn water__btn--minus water-earlier__btn"
            aria-label="One less glass"
            disabled={!data || glasses === 0}
            onClick={() => changeWater(date, -1)}
          >
            −
          </button>
          <div class="water-earlier__count" aria-live="polite" aria-atomic="true">
            <span class="water-earlier__num">{data ? glasses : ''}</span>
            <span class="water-earlier__unit">{glasses === 1 ? 'glass' : 'glasses'}</span>
          </div>
          <button
            type="button"
            class="water__btn water__btn--plus water-earlier__btn"
            aria-label="One more glass"
            disabled={!data}
            onClick={() => changeWater(date, 1)}
          >
            +
          </button>
        </div>
      </section>

      {back === '/' ? (
        <a class="btn btn--primary btn--done" href="#/">Done, back to today</a>
      ) : (
        <a class="btn btn--primary btn--done" href={href(back)}>Done, back to my day</a>
      )}
    </Screen>
  );
}
