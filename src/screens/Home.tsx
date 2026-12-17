// Home (mockups/Home.html): greeting, the four big buttons, water, "Today so far",
// Review my day, and Send data.

import type { ComponentChildren } from 'preact';
import { Screen, WarnBanner } from '../components/ui';
import { ChevronRight, Drop, Fork, HeartPulse, Plus, Pulse } from '../components/icons';
import { useBackupReminder, useDayData, useName, useNow } from '../hooks';
import { NameCard } from './Name';
import { daysAgo } from '../db/backup';
import { changeWater, mergeByTime } from '../db/repo';
import { longDate } from '../lib/dates';
import { bpStatusLine, todayRow } from '../lib/home';
import { href } from '../router';

function BigButton({
  to, icon, title, sub, primary,
}: { to: string; icon: ComponentChildren; title: string; sub: string; primary?: boolean }) {
  return (
    <a class={primary ? 'big-btn big-btn--primary' : 'big-btn'} href={to}>
      <span class="big-btn__head">
        {icon}
        <span class="big-btn__title">{title}</span>
      </span>
      <span class="big-btn__sub">{sub}</span>
    </a>
  );
}

export function Home() {
  const { today, time } = useNow();
  const data = useDayData(today);
  const items = data ? mergeByTime(data.entries) : [];
  const backup = useBackupReminder(today);
  const name = useName();

  return (
    <Screen home>
      <div class="greeting">
        <h1>{name ? `Hi ${name}` : 'Hi there'}</h1>
        <div class="greeting__date">{longDate(today)}</div>
      </div>

      {name === null && <NameCard />}

      <BigButton
        primary
        to="#/bp"
        icon={<HeartPulse color="#FFFFFF" />}
        title="Blood pressure check-in"
        sub={data ? bpStatusLine(data.entries.bp, time) : '\u00A0'}
      />
      <BigButton
        to="#/stool"
        icon={<Plus color="var(--text)" />}
        title="Log a bowel movement"
        sub="Tap right after, any time of day"
      />
      <BigButton to="#/food" icon={<Fork color="var(--text)" />} title="Log food" sub="Meals, snacks, and drinks" />
      <BigButton
        to="#/symptoms"
        icon={<Pulse color="var(--text)" />}
        title="How are you feeling?"
        sub="Palpitations, cramps, dizziness, and more"
      />

      <WaterCard date={today} glasses={data?.water ?? 0} loading={!data} />

      <section class="card today" aria-labelledby="today-title">
        <div class="today__head">
          <h2 id="today-title" class="today__title">Today so far</h2>
          {items.length > 0 && <div class="today__sub">Tap an entry to change or delete it</div>}
        </div>
        {data && !items.length && <div class="today__empty">Nothing logged yet today.</div>}
        {items.map((item) => {
          const row = todayRow(item);
          return (
            <a class="today__row" key={item.entry.id} href={href(`/${item.kind}/edit/${item.entry.id}`)}>
              <span class="today__label">{row.label}</span>
              <span class="today__value">
                <span>{row.value}</span>
                <ChevronRight size={18} color="var(--input-border)" />
              </span>
            </a>
          );
        })}
        <a class="btn btn--primary today__review" href="#/day">
          Review my day
          <ChevronRight color="#FFFFFF" />
        </a>
      </section>

      {backup?.due && (
        <WarnBanner
          title="Time to save a backup"
          body={backup.lastBackupAt
            ? `Your last one was ${daysAgo(backup.lastBackupAt, today)}. It keeps your log safe if this phone is lost.`
            : "You haven't saved one yet. It keeps your log safe if this phone is lost."}
          actionLabel="Back up now"
          actionHref="#/backup"
        />
      )}

      <a class="btn btn--secondary" href="#/send">Send data</a>
      {name && <a class="home__name-link" href="#/name">Change my name</a>}
    </Screen>
  );
}

function WaterCard({ date, glasses, loading }: { date: string; glasses: number; loading: boolean }) {
  return (
    <section class="water" aria-labelledby="water-title">
      <span class="water__info">
        <Drop color="var(--primary)" />
        <span class="water__text">
          <span class="water__title" id="water-title">Water</span>
          <span class="water__sub">glasses today</span>
          <a class="water__change" href="#/water">Change day</a>
        </span>
      </span>
      <button
        type="button"
        class="water__btn water__btn--minus"
        aria-label="One less glass of water"
        disabled={loading || glasses === 0}
        onClick={() => changeWater(date, -1)}
      >
        −
      </button>
      <span class="water__count" aria-live="polite" aria-atomic="true">
        <span aria-hidden="true">{loading ? '' : glasses}</span>
        <span class="sr-only">{glasses === 1 ? '1 glass of water today' : `${glasses} glasses of water today`}</span>
      </span>
      <button
        type="button"
        class="water__btn water__btn--plus"
        aria-label="One more glass of water"
        disabled={loading}
        onClick={() => changeWater(date, 1)}
      >
        +
      </button>
    </section>
  );
}
