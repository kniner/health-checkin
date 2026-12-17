// Checks every entry before it is saved, and tidies it (trims text, drops empty
// optional fields). Error messages are in plain words.

import { isISODate, isTime24 } from '../lib/dates';
import {
  BLOOD_OPTIONS, BP_STATUSES, BRISTOL_TYPES, FOOD_TAGS, MEALS, READING_COUNTS, SESSIONS,
  SEVERITIES, STOOL_COLORS, SYMPTOMS,
  type EntryInput, type EntryKind, type FoodTag, type SymptomItem,
} from './types';

export type FieldErrors = Record<string, string>;
export type Validated<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors };

/** Ranges a home monitor could plausibly show. Outside them is almost surely a typo. */
export const LIMITS = {
  systolic: [50, 260],
  diastolic: [30, 160],
  pulse: [25, 250],
  fingerPulse: [25, 250],
  o2: [50, 100],
  pi: [0, 20],
} as const;

const includes = <T>(list: readonly T[], v: unknown): v is T => list.includes(v as T);

function optText(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return t ? t : undefined;
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function checkBase(input: Record<string, unknown>, errors: FieldErrors) {
  if (!isISODate(input.date)) errors.date = 'Pick a date.';
  if (!isTime24(input.time)) errors.time = 'Pick a time.';
  return { date: input.date as string, time: input.time as string, timeLabel: optText(input.timeLabel) };
}

function checkRange(
  name: keyof typeof LIMITS,
  value: unknown,
  required: boolean,
  errors: FieldErrors,
  label: string,
): number | undefined {
  if (value === undefined || value === null || value === '') {
    if (required) errors[name] = `Enter the ${label}.`;
    return undefined;
  }
  const [min, max] = LIMITS[name];
  if (!isNum(value) || value < min || value > max) {
    errors[name] = `The ${label} looks off. Check it and try again.`;
    return undefined;
  }
  return value;
}

function validateBp(input: Record<string, unknown>): Validated<EntryInput<'bp'>> {
  const errors: FieldErrors = {};
  const base = checkBase(input, errors);
  if (!includes(SESSIONS, input.session)) errors.session = 'Pick morning or evening.';
  if (!includes(BP_STATUSES, input.status)) errors.status = 'Something went wrong. Try again.';
  const taken = input.status === 'taken';

  const systolic = checkRange('systolic', input.systolic, taken, errors, 'top number');
  const diastolic = checkRange('diastolic', input.diastolic, taken, errors, 'bottom number');
  const pulse = checkRange('pulse', input.pulse, taken, errors, 'pulse');
  if (systolic !== undefined && diastolic !== undefined && diastolic >= systolic) {
    errors.diastolic = 'The bottom number should be smaller than the top number.';
  }
  const fingerPulse = checkRange('fingerPulse', input.fingerPulse, false, errors, 'finger monitor pulse');
  const o2 = checkRange('o2', input.o2, false, errors, 'oxygen number');
  const pi = checkRange('pi', input.pi, false, errors, 'PI number');

  for (const flag of ['afib', 'ir'] as const) {
    if (input[flag] !== undefined && typeof input[flag] !== 'boolean') errors[flag] = 'Pick Yes or No.';
  }
  if (input.readings !== undefined && !includes(READING_COUNTS, input.readings)) {
    errors.readings = 'Pick 1, 2, 3, or Many.';
  }
  if (input.retries !== undefined && !(Number.isInteger(input.retries) && (input.retries as number) >= 0)) {
    errors.retries = 'Retries must be a whole number.';
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  const value: EntryInput<'bp'> = {
    ...base,
    session: input.session as EntryInput<'bp'>['session'],
    status: input.status as EntryInput<'bp'>['status'],
    systolic, diastolic, pulse,
    afib: input.afib as boolean | undefined,
    ir: input.ir as boolean | undefined,
    readings: input.readings as EntryInput<'bp'>['readings'],
    retries: input.retries as number | undefined,
    fingerPulse, o2, pi,
    notes: optText(input.notes),
  };
  return { ok: true, value: stripUndefined(value) };
}

function validateStool(input: Record<string, unknown>): Validated<EntryInput<'stool'>> {
  const errors: FieldErrors = {};
  const base = checkBase(input, errors);
  if (!includes(BRISTOL_TYPES, input.bristol)) errors.bristol = 'Pick the type that looks most like it (1 to 7).';
  if (!includes(STOOL_COLORS, input.color)) errors.color = 'Pick a color.';
  if (!includes(BLOOD_OPTIONS, input.blood)) errors.blood = 'Pick an answer for "Any blood?".';
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: stripUndefined({
      ...base,
      bristol: input.bristol as EntryInput<'stool'>['bristol'],
      color: input.color as EntryInput<'stool'>['color'],
      blood: input.blood as EntryInput<'stool'>['blood'],
      description: optText(input.description),
    }),
  };
}

function validateFood(input: Record<string, unknown>): Validated<EntryInput<'food'>> {
  const errors: FieldErrors = {};
  const base = checkBase(input, errors);
  if (!includes(MEALS, input.meal)) errors.meal = 'Pick which meal.';
  const text = optText(input.text);
  if (!text) errors.text = 'Write what you had.';
  const rawTags = Array.isArray(input.tags) ? input.tags : [];
  if (!Array.isArray(input.tags) || !rawTags.every((t) => includes(FOOD_TAGS, t))) {
    errors.tags = 'Something went wrong with the food list. Try again.';
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  // Keep tags unique and in the on-screen order.
  const tags = FOOD_TAGS.filter((t) => rawTags.includes(t)) as FoodTag[];
  return {
    ok: true,
    value: stripUndefined({ ...base, meal: input.meal as EntryInput<'food'>['meal'], text: text!, tags }),
  };
}

function validateSymptoms(input: Record<string, unknown>): Validated<EntryInput<'symptoms'>> {
  const errors: FieldErrors = {};
  const base = checkBase(input, errors);
  const feltFine = input.feltFine === true;
  const rawItems = Array.isArray(input.items) ? input.items : null;
  const other = optText(input.other);

  if (!rawItems) {
    errors.items = 'Something went wrong. Try again.';
  } else {
    const seen = new Set<string>();
    for (const it of rawItems as Partial<SymptomItem>[]) {
      if (!it || !includes(SYMPTOMS, it.name) || seen.has(it.name)) {
        errors.items = 'Something went wrong. Try again.';
        break;
      }
      seen.add(it.name);
      if (!includes(SEVERITIES, it.severity)) errors[`severity.${it.name}`] = 'Pick how bad it is.';
    }
    if (feltFine && rawItems.length) errors.items = 'Clear your symptoms first, or save them instead.';
    if (!feltFine && !rawItems.length && !other) {
      errors.items = 'Tap what you\'re feeling, or tap "I feel fine today".';
    }
  }
  if (Object.keys(errors).length) return { ok: false, errors };

  // Keep symptoms in the on-screen order.
  const items = SYMPTOMS.flatMap((name) => {
    const it = (rawItems as SymptomItem[]).find((i) => i.name === name);
    return it ? [{ name, severity: it.severity }] : [];
  });
  return { ok: true, value: stripUndefined({ ...base, items, other, feltFine }) };
}

const validators = {
  bp: validateBp,
  stool: validateStool,
  food: validateFood,
  symptoms: validateSymptoms,
} satisfies { [K in EntryKind]: (i: Record<string, unknown>) => Validated<EntryInput<K>> };

export function validateEntry<K extends EntryKind>(kind: K, input: unknown): Validated<EntryInput<K>> {
  if (!input || typeof input !== 'object') return { ok: false, errors: { form: 'Something went wrong. Try again.' } };
  return validators[kind](input as Record<string, unknown>) as Validated<EntryInput<K>>;
}

export function validateGlasses(n: unknown): n is number {
  return Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 40;
}

export function validateEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
}

function stripUndefined<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k];
  return o;
}
