// My numbers (mockups/MyNumbers.html): averages and charts for the last 7 or 30
// days, and "Patterns we noticed" from the whole log. Linked from My day.

import { useEffect, useState } from 'preact/hooks';
import { BackLink, ChoiceGroup, Screen } from '../components/ui';
import { useNow } from '../hooks';
import { allEntriesInRange, firstEntryDate, onDataChange } from '../db/repo';
import type { DayEntries } from '../db/types';
import { addDays, parseISODate, shortDate, type ISODate } from '../lib/dates';
import {
  findPatterns, PATTERN_LABELS, summarizeRange,
  type NumbersSummary, type Pattern, type Point, type Rich, type StoolCard,
} from '../lib/numbers';

type Range = '7' | '30';

interface Loaded {
  entries: DayEntries;
  first: ISODate | undefined;
}

function useWholeLog(today: ISODate): Loaded | undefined {
  const [data, setData] = useState<Loaded>();
  useEffect(() => {
    let live = true;
    const run = () =>
      Promise.all([allEntriesInRange('0000-01-01', today), firstEntryDate()]).then(([entries, first]) => {
        if (live) setData({ entries, first });
      });
    run();
    const off = onDataChange(run);
    return () => { live = false; off(); };
  }, [today]);
  return data;
}

export function MyNumbers({ back }: { back: string }) {
  const { today } = useNow();
  const [range, setRange] = useState<Range>('7');
  const data = useWholeLog(today);
  const rangeStart = addDays(today, range === '7' ? -6 : -29);
  // Don't show empty days from before he started logging.
  const start = data?.first && data.first > rangeStart && data.first <= today ? data.first : rangeStart;
  const summary = data && summarizeRange(data.entries, start, today, today);
  const patterns = data && findPatterns(data.entries);
  const days = range === '7' ? 'the last 7 days' : 'the last 30 days';

  return (
    <Screen>
      <BackLink to={`#${back}`} label={back.startsWith('/day') ? 'My day' : 'Home'} />
      <h1 class="num-title">My numbers</h1>

      <ChoiceGroup<Range>
        question="Which days?"
        hideQuestion
        columns={2}
        gapSm
        choiceClass="choice--range-lg"
        value={range}
        onChange={setRange}
        options={[{ value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }]}
      />

      {summary && (
        <>
          <BpSection s={summary} days={days} />
          <PulseSection s={summary} days={days} />
          <StoolSection card={summary.stool} range={range} today={today} />
        </>
      )}
      {patterns && <Patterns patterns={patterns} since={data?.first} />}
    </Screen>
  );
}

function CardHead({ title, dot }: { title: string; dot: string }) {
  return (
    <div class="num-card__head">
      <span class="num-card__dot" style={{ background: dot }} aria-hidden="true" />
      <h2>{title}</h2>
    </div>
  );
}

function BpSection({ s, days }: { s: NumbersSummary; days: string }) {
  return (
    <section class="card num-card" aria-label="Blood pressure">
      <CardHead title="Blood pressure" dot="#C8322B" />
      {s.bp ? (
        <>
          <div class="num-card__big">
            <span class="num-card__value">{s.bp.avgSys}/{s.bp.avgDia}</span>
            <span class="num-card__sub">average, {s.bp.count === 1 ? '1 reading' : `${s.bp.count} readings`}</span>
          </div>
          <LineChart
            label={`Blood pressure readings over ${days}`}
            series={[{ points: s.bp.sys, color: 'var(--primary)' }, { points: s.bp.dia, color: 'var(--warn-border)' }]}
            step={30}
          />
          <div class="num-legend">
            <span><span class="num-legend__line" style={{ background: 'var(--primary)' }} />Top number</span>
            <span><span class="num-legend__line" style={{ background: 'var(--warn-border)' }} />Bottom number</span>
          </div>
        </>
      ) : (
        <p class="num-card__empty">No blood pressure readings in {days}.</p>
      )}
    </section>
  );
}

function PulseSection({ s, days }: { s: NumbersSummary; days: string }) {
  const p = s.pulse;
  return (
    <section class="card num-card" aria-label="Pulse">
      <CardHead title="Pulse" dot="#C8322B" />
      {p ? (
        <>
          <div class="num-card__big">
            <span class="num-card__value">{p.avg}</span>
            <span class="num-card__sub">
              average
              {p.over100 > 0 && <> · <strong class="num-card__alert">{p.over100 === 1 ? '1 reading' : `${p.over100} readings`} over 100</strong></>}
            </span>
          </div>
          <LineChart
            label={`Pulse readings over ${days}${p.over100 ? `, ${p.over100} above 100` : ''}`}
            series={[{ points: p.points, color: 'var(--primary)' }]}
            step={50}
            floor={50}
            ceiling={150}
            limit={100}
          />
        </>
      ) : (
        <p class="num-card__empty">No pulse readings in {days}.</p>
      )}
    </section>
  );
}

// ---- Line chart -----------------------------------------------------------------------

const W = 350;
const H = 150;
const LEFT = 34;
const RIGHT = 340;
const TOP = 10;
const BOTTOM = 126;

interface Series { points: Point[]; color: string }

/**
 * Readings in order, evenly spaced, like the mockup. The y axis has three or more
 * gridlines `step` apart. `limit` draws a red line (pulse 100), and readings over
 * it get a larger red dot, so they stand out by size and by the line, not by color alone.
 */
function LineChart({ label, series, step, floor, ceiling, limit }: {
  label: string; series: Series[]; step: number; floor?: number; ceiling?: number; limit?: number;
}) {
  const values = series.flatMap((s) => s.points.map((p) => p.value));
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  // Gridlines at round numbers near the data; the chart itself stretches a little
  // past them so a reading just outside (59 with a line at 60) still fits.
  let lo = Math.round(minV / step) * step;
  let hi = Math.round(maxV / step) * step;
  if (floor !== undefined) lo = Math.min(lo, floor);
  if (ceiling !== undefined) hi = Math.max(hi, ceiling);
  while ((hi - lo) / step < 2) { hi += step; if ((hi - lo) / step < 2) lo -= step; }
  const pad = step * 0.15;
  const dLo = Math.min(lo, minV) - pad;
  const dHi = Math.max(hi, maxV) + pad;
  const n = series[0].points.length;
  const x = (i: number) => (n === 1 ? RIGHT - 10 : LEFT + (i * (RIGHT - 10 - LEFT)) / (n - 1));
  const y = (v: number) => BOTTOM - ((v - dLo) / (dHi - dLo)) * (BOTTOM - TOP);
  const grid: number[] = [];
  for (let v = lo; v <= hi; v += step) grid.push(v);
  const first = series[0].points[0];
  const last = series[0].points[n - 1];

  return (
    <svg class="num-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {grid.map((v) => (
        <g key={v}>
          <line x1={LEFT} x2={RIGHT} y1={y(v)} y2={y(v)} stroke={v === limit ? '#C8322B' : '#E2DED3'} stroke-width={v === limit ? 1.5 : 1} opacity={v === limit ? 0.6 : 1} />
          <text x={LEFT - 8} y={y(v) + 4} text-anchor="end" font-size="13" fill={v === limit ? '#A3241E' : '#4A4943'}>{v}</text>
        </g>
      ))}
      {limit !== undefined && !grid.includes(limit) && (
        <line x1={LEFT} x2={RIGHT} y1={y(limit)} y2={y(limit)} stroke="#C8322B" stroke-width={1.5} opacity={0.6} />
      )}
      {series.map((s, si) => (
        <g key={si}>
          {n > 1 && (
            <polyline
              points={s.points.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')}
              fill="none"
              stroke={s.color}
              stroke-width={3}
              stroke-linejoin="round"
            />
          )}
          {s.points.map((p, i) => (limit !== undefined && p.value > limit
            ? <circle key={i} cx={x(i)} cy={y(p.value)} r={6} fill="#C8322B" />
            : i === n - 1 ? <circle key={i} cx={x(i)} cy={y(p.value)} r={5} fill={s.color} /> : null))}
        </g>
      ))}
      <text x={LEFT} y={H - 6} font-size="13" fill="#4A4943">{shortDate(first.date)}</text>
      {n > 1 && last.date !== first.date && (
        <text x={RIGHT} y={H - 6} text-anchor="end" font-size="13" fill="#4A4943">{shortDate(last.date)}</text>
      )}
    </svg>
  );
}

// ---- Bowel movements -------------------------------------------------------------------

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function tileClass(t: number | null): string {
  if (t === null) return 'stool-tile stool-tile--none';
  if (t === 7) return 'stool-tile stool-tile--watery';
  if (t === 6 || t <= 2) return 'stool-tile stool-tile--off';
  return 'stool-tile stool-tile--normal';
}

function StoolSection({ card, range, today }: { card: StoolCard; range: Range; today: ISODate }) {
  const period = range === '7' ? 'this week' : 'in these 30 days';
  return (
    <section class="card num-card" aria-label="Bowel movements">
      <CardHead title="Bowel movements" dot="#B8860B" />
      <div class="num-card__sub">Loosest of each day (1 hard · 4 normal · 7 watery)</div>
      <div class="stool-days">
        {card.days.map((d) => {
          const label = range === '7' ? WEEKDAY[parseISODate(d.date).getDay()] : shortDate(d.date).split(' ')[1];
          return (
            <div class="stool-day" key={d.date}>
              <div
                class={tileClass(d.loosest)}
                role="img"
                aria-label={`${shortDate(d.date)}: ${d.loosest === null ? 'nothing logged' : `Type ${d.loosest}`}`}
              >
                {d.loosest ?? '–'}
              </div>
              <span class={d.date === today ? 'stool-day__label stool-day__label--today' : 'stool-day__label'}>{label}</span>
            </div>
          );
        })}
      </div>
      <p class="num-card__text">
        {card.logged === 0 ? (
          'No bowel movements logged in these days.'
        ) : (
          <>
            {card.watery > 0
              ? <><strong>{card.watery} of {card.days.length} days</strong> had a watery (Type 7).</>
              : 'No watery (Type 7) days.'}
            {card.today && <> Today was a {card.today.loosest}{card.today.best ? `, the best day ${period}` : ''}.</>}
          </>
        )}
      </p>
    </section>
  );
}

// ---- Patterns ------------------------------------------------------------------------------

function RichText({ parts }: { parts: Rich }) {
  return <>{parts.map((p, i) => (typeof p === 'string' ? p : <strong key={i}>{p.strong}</strong>))}</>;
}

function Patterns({ patterns, since }: { patterns: Pattern[]; since: ISODate | undefined }) {
  return (
    <section class="card patterns" aria-labelledby="patterns-title">
      <div class="patterns__head">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.5-4.5" />
        </svg>
        <h2 id="patterns-title">Patterns we noticed</h2>
      </div>
      {since && <div class="patterns__since">From everything you've logged since {shortDate(since)}</div>}
      {patterns.map((p, i) => (
        <div class={i === patterns.length - 1 ? 'pattern pattern--last' : 'pattern'} key={p.key}>
          <span class={`pattern__label pattern__label--${p.label}`}>{PATTERN_LABELS[p.label]}</span>
          <div class="pattern__text"><RichText parts={p.text} /></div>
          <div class="pattern__note">{p.note}</div>
        </div>
      ))}
      <div class="patterns__disclaimer">These are patterns in your log, not a diagnosis. Share them with your doctor.</div>
    </section>
  );
}
