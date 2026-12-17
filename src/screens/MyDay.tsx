// My day (mockups/DailyReview.html and DailyReviewMissing.html): step through days,
// see what was logged, fix or add things, rate the day, and say it looks right.

import { useState } from 'preact/hooks';
import { BackLink, Card, ChoiceGroup, Modal, Screen, WarnBanner, showToast } from '../components/ui';
import { Calendar, Check, ChevronLeft, ChevronRight, Plus } from '../components/icons';
import { useDayData, useDayReview, useNow, useTrackingStart } from '../hooks';
import { mergeByTime, saveDayReview } from '../db/repo';
import { RATINGS, RATING_LABELS, type AnyEntry, type Rating } from '../db/types';
import { addDays, dayTitle, isISODate, relativeDay, type ISODate } from '../lib/dates';
import { summarizeDay } from '../lib/dayReview';
import { bpDetail, entryWhen, foodDetail, mealName, stoolSummary, symptomSummary } from '../lib/summary';
import { href, navigate } from '../router';

/** The date to show: the one in the link, or today if it's missing, bad, or in the future. */
export function dayFromParam(param: string | undefined, today: ISODate): ISODate {
  return param && isISODate(param) && param <= today ? param : today;
}

export function MyDay({ date: param }: { date?: string }) {
  const { today, time } = useNow();
  const date = dayFromParam(param, today);
  const data = useDayData(date);
  const review = useDayReview(date);
  const trackingStart = useTrackingStart();
  const [adding, setAdding] = useState(false);

  const back = `/day/${date}`;
  const rel = relativeDay(date, today);
  const isToday = date === today;
  const ready = data && trackingStart !== undefined;
  const summary = ready
    ? summarizeDay(date, data.entries, data.water, { today, now: time, trackingStart: trackingStart ?? today })
    : null;
  const items = data ? mergeByTime(data.entries) : [];

  const bannerHref = (kind: 'bp' | 'symptoms') =>
    kind === 'bp'
      ? href('/bp', { date, session: 'PM', back })
      : href('/symptoms', { date, back });

  const rate = (rating: Rating) => saveDayReview({ date, rating, confirmed: review?.confirmed ?? false });

  const looksRight = async () => {
    await saveDayReview({ date, rating: review?.rating, confirmed: true });
    showToast('Saved. Thanks for checking your day.');
    navigate('/');
  };

  return (
    <Screen>
      <BackLink to="#/" label="Home" />
      <h1 class="page-title">My day</h1>

      <div class="day-stepper">
        <a class="day-stepper__btn" href={href(`/day/${addDays(date, -1)}`)} aria-label="Previous day">
          <ChevronLeft size={24} color="var(--text)" />
        </a>
        <a
          class="day-picker-link"
          href={href('/pick', { date })}
          aria-label={`${dayTitle(date)}. Tap to pick another day`}
        >
          <span class="day-picker-link__date">
            <Calendar color="var(--primary)" />
            {dayTitle(date)}
          </span>
          <span class="day-picker-link__sub">{rel ? `${rel} · tap to pick a day` : 'Tap to pick a day'}</span>
        </a>
        {isToday ? (
          <button type="button" class="day-stepper__btn day-stepper__btn--off" aria-label="Next day" disabled>
            <ChevronRight size={24} color="var(--disabled-text)" />
          </button>
        ) : (
          <a class="day-stepper__btn" href={href(`/day/${addDays(date, 1)}`)} aria-label="Next day">
            <ChevronRight size={24} color="var(--text)" />
          </a>
        )}
      </div>

      <div class="tiles">
        {(summary?.tiles ?? []).map((t) => (
          <div class={t.warn ? 'tile tile--warn' : 'tile'} key={t.label}>
            <span class="tile__value">{t.value}</span>
            <span class="tile__label">{t.label}</span>
          </div>
        ))}
      </div>

      {summary?.banners.map((b) => (
        <WarnBanner key={b.kind} title={b.title} body={b.body} actionLabel={b.action} actionHref={bannerHref(b.kind)} />
      ))}

      <section class="card logged" aria-labelledby="logged-title">
        <div class="logged__head">
          <h2 id="logged-title" class="logged__title">Everything you logged</h2>
          {items.length > 0 && <span class="logged__sub">Tap an entry to change or delete it</span>}
        </div>
        {data && !items.length && <div class="logged__empty">Nothing logged this day.</div>}
        {items.map((item) => <LoggedRow key={item.entry.id} item={item} back={back} />)}
        <button type="button" class="logged__add" onClick={() => setAdding(true)}>
          <Plus size={22} color="var(--primary)" strokeWidth={2.5} />
          Add something I missed
        </button>
      </section>

      <Card class="rating">
        <ChoiceGroup
          question={isToday ? 'How was today overall?' : 'How was this day overall?'}
          questionClass="question question--lg"
          options={RATINGS.map((r) => ({ value: r, label: RATING_LABELS[r] }))}
          value={review?.rating}
          onChange={rate}
          columns={3}
          gapSm
          choiceClass="choice--rating"
        />
      </Card>

      <button type="button" class="btn btn--primary btn--done" onClick={looksRight}>
        <Check size={24} strokeWidth={3} color="#FFFFFF" />
        Day looks right
      </button>
      {review?.confirmed && <div class="confirmed-note">You already said this day looks right.</div>}

      <a class="btn btn--secondary numbers-link" href={href('/numbers', { back })}>See my numbers</a>

      <AddMissed open={adding} date={date} isToday={isToday} back={back} onClose={() => setAdding(false)} />
    </Screen>
  );
}

const DOT_CLASS: Record<AnyEntry['kind'], string> = {
  bp: 'dot--bp',
  stool: 'dot--stool',
  food: 'dot--food',
  symptoms: 'dot--symptoms',
};

function LoggedRow({ item, back }: { item: AnyEntry; back: string }) {
  let title: string;
  let detail: string;
  switch (item.kind) {
    case 'bp': title = 'Blood pressure'; detail = bpDetail(item.entry); break;
    case 'stool': title = 'Bowel movement'; detail = stoolSummary(item.entry); break;
    case 'food': title = mealName(item.entry); detail = foodDetail(item.entry); break;
    case 'symptoms': title = 'Symptoms'; detail = symptomSummary(item.entry); break;
  }
  return (
    <a class="logged__row" href={href(`/${item.kind}/edit/${item.entry.id}`, { back })}>
      <span class={`dot ${DOT_CLASS[item.kind]}`} aria-hidden="true" />
      <span class="logged__text">
        <span class="logged__when">{entryWhen(item.entry)}</span>
        <span class="logged__what">{title}</span>
        <span class="logged__detail">{detail}</span>
      </span>
      <ChevronRight color="var(--input-border)" />
    </a>
  );
}

/** "Add something I missed": pick what to add, already set to this day. */
function AddMissed({
  open, date, isToday, back, onClose,
}: { open: boolean; date: ISODate; isToday: boolean; back: string; onClose: () => void }) {
  const choices: [string, string][] = [
    ['Blood pressure', href('/bp', { date: isToday ? undefined : date, back })],
    ['Bowel movement', href('/stool', { date: isToday ? undefined : date, back })],
    ['Food', href('/food', { date: isToday ? undefined : date, back })],
    ['How I felt', href('/symptoms', { date: isToday ? undefined : date, back })],
  ];
  if (!isToday) choices.push(['Water', href('/water', { date, back })]);
  return (
    <Modal open={open} title="What did you miss?" onClose={onClose}>
      <div class="add-list">
        {choices.map(([label, to]) => (
          <a key={label} class="btn btn--secondary add-list__item" href={to}>{label}</a>
        ))}
      </div>
      <button type="button" class="btn btn--outline-dark" onClick={onClose}>Cancel</button>
    </Modal>
  );
}
