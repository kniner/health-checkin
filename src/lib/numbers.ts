// What My numbers shows (mockups/MyNumbers.html): averages and charts for the
// chosen days, and "Patterns we noticed" from his whole log.
//
// The patterns compare groups only when there is enough data, and label results
// honestly (CLAUDE.md):
// - Too early to tell: fewer than MIN_GROUP readings in either group, or, for
//   food, under about 2 weeks of meals.
// - Likely pattern: both tests agree (p < 0.05).
// - Worth watching: one test, or a weaker result (p < 0.10).
// - No real difference: otherwise.
// Each pattern says how many readings it is based on.

import type { BpEntry, DayEntries, FoodEntry, FoodTag, StoolEntry } from '../db/types';
import { FOOD_TAG_LABELS, FOOD_TAGS } from '../db/types';
import { dateRange, parseISODate, type ISODate } from './dates';
import { fisherExact, mannWhitney, mean, welchT } from './stats';

export const MIN_GROUP = 5;
export const FOOD_DAYS_NEEDED = 14;

type Taken = BpEntry & { systolic: number; diastolic: number; pulse: number };

export function takenReadings(bp: BpEntry[]): Taken[] {
  return bp.filter((e): e is Taken =>
    e.status === 'taken' && e.systolic !== undefined && e.diastolic !== undefined && e.pulse !== undefined);
}

// ---- Cards for the chosen days ----------------------------------------------------

export interface Point { date: ISODate; time: string; value: number }

export interface BpCard {
  count: number;
  avgSys: number;
  avgDia: number;
  sys: Point[];
  dia: Point[];
}

export interface PulseCard {
  count: number;
  avg: number;
  over100: number;
  points: Point[];
}

export interface StoolDay {
  date: ISODate;
  /** Highest Bristol type that day (the loosest), or null when none was logged. */
  loosest: number | null;
}

export interface StoolCard {
  days: StoolDay[];
  /** Days that had a Type 7. */
  watery: number;
  /** Days with at least one bowel movement logged. */
  logged: number;
  /** Today's loosest, and whether it was the best day (closest to Type 4) in the range. */
  today: { loosest: number; best: boolean } | null;
}

export interface NumbersSummary {
  bp: BpCard | null;
  pulse: PulseCard | null;
  stool: StoolCard;
}

const point = (e: Taken, value: number): Point => ({ date: e.date, time: e.time, value });

export function summarizeRange(entries: DayEntries, start: ISODate, end: ISODate, today: ISODate): NumbersSummary {
  const taken = takenReadings(entries.bp).filter((e) => e.date >= start && e.date <= end);

  const bp: BpCard | null = taken.length
    ? {
        count: taken.length,
        avgSys: Math.round(mean(taken.map((e) => e.systolic))),
        avgDia: Math.round(mean(taken.map((e) => e.diastolic))),
        sys: taken.map((e) => point(e, e.systolic)),
        dia: taken.map((e) => point(e, e.diastolic)),
      }
    : null;

  const pulse: PulseCard | null = taken.length
    ? {
        count: taken.length,
        avg: Math.round(mean(taken.map((e) => e.pulse))),
        over100: taken.filter((e) => e.pulse > 100).length,
        points: taken.map((e) => point(e, e.pulse)),
      }
    : null;

  const loosest = new Map<ISODate, number>();
  for (const s of entries.stool) {
    if (s.date < start || s.date > end) continue;
    loosest.set(s.date, Math.max(loosest.get(s.date) ?? 0, s.bristol));
  }
  const days = dateRange(start, end).map((date) => ({ date, loosest: loosest.get(date) ?? null }));
  const off = (t: number) => Math.abs(t - 4);
  const t = loosest.get(today);
  const others = [...loosest].filter(([d]) => d !== today).map(([, v]) => off(v));
  const stool: StoolCard = {
    days,
    watery: [...loosest.values()].filter((v) => v === 7).length,
    logged: loosest.size,
    today: t === undefined ? null : { loosest: t, best: others.length > 0 && others.every((o) => off(t) < o) },
  };

  return { bp, pulse, stool };
}

// ---- Patterns ----------------------------------------------------------------------

export type PatternLabel = 'likely' | 'watch' | 'none' | 'early';

export const PATTERN_LABELS: Record<PatternLabel, string> = {
  likely: 'Likely pattern',
  watch: 'Worth watching',
  none: 'No real difference',
  early: 'Too early to tell',
};

/** Text with some parts in bold. */
export type Rich = (string | { strong: string })[];

export interface Pattern {
  key: 'afib' | 'ampm' | 'food';
  label: PatternLabel;
  text: Rich;
  note: string;
}

/** Label for two groups compared with both tests. */
export function compareLabel(a: number[], b: number[]): PatternLabel {
  if (a.length < MIN_GROUP || b.length < MIN_GROUP) return 'early';
  const p1 = welchT(a, b).p;
  const p2 = mannWhitney(a, b).p;
  if (Math.max(p1, p2) < 0.05) return 'likely';
  if (Math.min(p1, p2) < 0.1) return 'watch';
  return 'none';
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function afibPattern(taken: Taken[]): Pattern {
  const withAfib = taken.filter((e) => e.afib === true).map((e) => e.pulse);
  const without = taken.filter((e) => e.afib === false).map((e) => e.pulse);
  const label = compareLabel(withAfib, without);
  const note = `Based on ${plural(withAfib.length, 'AFib reading')} and ${without.length} without`;
  if (label === 'early') {
    return {
      key: 'afib', label,
      text: [`AFib and pulse: we'll compare your pulse with and without AFib once there are at least ${MIN_GROUP} of each.`],
      note: `${note} so far`,
    };
  }
  const a = Math.round(mean(withAfib));
  const b = Math.round(mean(without));
  const dir = a >= b ? 'higher' : 'lower';
  const text: Rich =
    label === 'likely'
      ? [`Your pulse runs ${dir} when the cuff shows AFib: `, { strong: String(a) }, ' on average, compared with ', { strong: String(b) }, " when it doesn't."]
      : label === 'watch'
        ? [`Your pulse may run a little ${dir} when the cuff shows AFib (${a} vs ${b}), but not by enough to be sure yet.`]
        : [`Your pulse is about the same with and without AFib (${a} vs ${b}).`];
  return { key: 'afib', label, text, note };
}

function ampmPattern(taken: Taken[]): Pattern {
  const amR = taken.filter((e) => e.session === 'AM');
  const pmR = taken.filter((e) => e.session === 'PM');
  const label = compareLabel(amR.map((e) => e.systolic), pmR.map((e) => e.systolic));
  const note = `Based on ${amR.length} morning and ${pmR.length} evening readings`;
  if (label === 'early') {
    return {
      key: 'ampm', label,
      text: [`Mornings and evenings: we'll compare them once there are at least ${MIN_GROUP} of each.`],
      note: `${note} so far`,
    };
  }
  const bp = (xs: Taken[]) => `${Math.round(mean(xs.map((e) => e.systolic)))}/${Math.round(mean(xs.map((e) => e.diastolic)))}`;
  const pmHigher = mean(pmR.map((e) => e.systolic)) >= mean(amR.map((e) => e.systolic));
  const [hi, lo] = pmHigher ? ['Evenings', 'mornings'] : ['Mornings', 'evenings'];
  const nums = pmHigher ? `${bp(pmR)} vs ${bp(amR)}` : `${bp(amR)} vs ${bp(pmR)}`;
  const text: Rich =
    label === 'likely'
      ? [`${hi} run higher than ${lo}: `, { strong: nums.split(' vs ')[0] }, ' compared with ', { strong: nums.split(' vs ')[1] }, '.']
      : label === 'watch'
        ? [`${hi} run a little higher than ${lo} (${nums}), but not by enough to be sure yet.`]
        : [`Mornings and evenings are about the same (${bp(amR)} vs ${bp(pmR)}).`];
  return { key: 'ampm', label, text, note };
}

const minutes = (e: { date: ISODate; time: string }) => {
  const d = parseISODate(e.date);
  const [h, m] = e.time.split(':').map(Number);
  return d.getTime() / 60000 + h * 60 + m;
};

/** Whether a loose stool (Type 6 or 7) came within 24 hours after the meal. */
function looseAfter(meal: FoodEntry, loose: number[]): boolean {
  const t = minutes(meal);
  return loose.some((s) => s > t && s <= t + 24 * 60);
}

function foodPattern(food: FoodEntry[], stool: StoolEntry[]): Pattern {
  const foodDays = new Set(food.map((f) => f.date)).size;
  if (foodDays < FOOD_DAYS_NEEDED) {
    return {
      key: 'food', label: 'early',
      text: ["Food and bowel movements: keep logging meals. After about 2 weeks we'll check whether certain foods tend to come before loose stools."],
      note: `${plural(food.length, 'meal')} logged so far`,
    };
  }
  const loose = stool.filter((s) => s.bristol >= 6).map(minutes);
  const meals = food.map((f) => ({ tags: f.tags, loose: looseAfter(f, loose) }));
  const note = `Based on ${food.length} meals and the 24 hours after each`;

  // Test each tag that has enough meals with and without it. Testing several tags
  // at once makes a chance result more likely, so "Likely" needs p < 0.05 after
  // multiplying by the number of tags tested (Bonferroni).
  const results: { tag: FoodTag; a: number; n1: number; c: number; n0: number; p: number }[] = [];
  for (const tag of FOOD_TAGS) {
    const withTag = meals.filter((m) => m.tags.includes(tag));
    const withoutTag = meals.filter((m) => !m.tags.includes(tag));
    if (withTag.length < MIN_GROUP || withoutTag.length < MIN_GROUP) continue;
    const a = withTag.filter((m) => m.loose).length;
    const c = withoutTag.filter((m) => m.loose).length;
    if (a / withTag.length <= c / withoutTag.length) continue; // only "more often after"
    results.push({ tag, a, n1: withTag.length, c, n0: withoutTag.length, p: fisherExact(a, withTag.length - a, c, withoutTag.length - c) });
  }
  const tested = FOOD_TAGS.filter((tag) => {
    const n = meals.filter((m) => m.tags.includes(tag)).length;
    return n >= MIN_GROUP && meals.length - n >= MIN_GROUP;
  }).length;
  if (tested === 0) {
    return {
      key: 'food', label: 'early',
      text: [`Food and bowel movements: tap the food tags (like Dairy or Spicy) when you log meals, so we can compare. Each needs at least ${MIN_GROUP} meals.`],
      note: `${plural(food.length, 'meal')} logged so far`,
    };
  }
  const best = results.sort((x, y) => x.p - y.p)[0];
  const pct = (k: number, n: number) => `${Math.round((k / n) * 100)}%`;
  if (best && best.p * tested < 0.05) {
    const name = FOOD_TAG_LABELS[best.tag].toLowerCase();
    return {
      key: 'food', label: 'likely',
      text: [`Loose stools came more often in the day after `, { strong: name }, ` meals: ${best.a} of ${best.n1} times (${pct(best.a, best.n1)}), compared with ${pct(best.c, best.n0)} after other meals.`],
      note,
    };
  }
  if (best && best.p < 0.05) {
    const name = FOOD_TAG_LABELS[best.tag].toLowerCase();
    return {
      key: 'food', label: 'watch',
      text: [`Loose stools may come more often after ${name} meals (${best.a} of ${best.n1} times, ${pct(best.a, best.n1)}, vs ${pct(best.c, best.n0)} after other meals), but it's not clear yet.`],
      note,
    };
  }
  return {
    key: 'food', label: 'none',
    text: ['No food stood out before loose stools.'],
    note,
  };
}

const ORDER: PatternLabel[] = ['likely', 'watch', 'none', 'early'];

/** Patterns from his whole log, strongest first. */
export function findPatterns(all: DayEntries): Pattern[] {
  const taken = takenReadings(all.bp);
  return [afibPattern(taken), ampmPattern(taken), foodPattern(all.food, all.stool)]
    .map((p, i) => ({ p, i }))
    .sort((x, y) => ORDER.indexOf(x.p.label) - ORDER.indexOf(y.p.label) || x.i - y.i)
    .map(({ p }) => p);
}
