import type { ISODate, Time24 } from '../lib/dates';

// ---------------------------------------------------------------------------
// Choices. Labels match the mockups word for word.
// ---------------------------------------------------------------------------

export const BP_STATUSES = ['taken', 'hunting', 'forgot', 'skipped'] as const;
export type BpStatus = (typeof BP_STATUSES)[number];
export const BP_STATUS_LABELS: Record<BpStatus, string> = {
  taken: 'Taken',
  hunting: 'Hunting',
  forgot: 'Forgot',
  skipped: 'Skipped',
};

export const SESSIONS = ['AM', 'PM'] as const;
export type Session = (typeof SESSIONS)[number];

export const READING_COUNTS = [1, 2, 3, 'many'] as const;
export type ReadingCount = (typeof READING_COUNTS)[number];

export const BRISTOL_TYPES = [1, 2, 3, 4, 5, 6, 7] as const;
export type BristolType = (typeof BRISTOL_TYPES)[number];
export const BRISTOL_LABELS: Record<BristolType, string> = {
  1: 'Hard, separate lumps',
  2: 'Lumpy sausage',
  3: 'Sausage with cracks',
  4: 'Smooth and soft (normal)',
  5: 'Soft blobs',
  6: 'Mushy, ragged edges',
  7: 'Watery, no solid pieces',
};

export const STOOL_COLORS = ['brown', 'green', 'yellow', 'pale', 'black', 'red'] as const;
export type StoolColor = (typeof STOOL_COLORS)[number];
export const STOOL_COLOR_LABELS: Record<StoolColor, string> = {
  brown: 'Brown',
  green: 'Green',
  yellow: 'Yellow',
  pale: 'Pale or clay',
  black: 'Black',
  red: 'Red or maroon',
};
/** Swatch fills from the mockup. Always shown with the word, never alone. */
export const STOOL_COLOR_SWATCHES: Record<StoolColor, string> = {
  brown: '#7A4E2D',
  green: '#4E7A3A',
  yellow: '#D9B23A',
  pale: '#D8D0BC',
  black: '#1C1C1A',
  red: '#9E2A2B',
};

export const BLOOD_OPTIONS = ['none', 'streaks', 'mixed', 'tar'] as const;
export type Blood = (typeof BLOOD_OPTIONS)[number];
export const BLOOD_LABELS: Record<Blood, string> = {
  none: 'None',
  streaks: 'Streaks on paper',
  mixed: 'Mixed in',
  tar: 'Black and sticky (tar)',
};

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type Meal = (typeof MEALS)[number];
export const MEAL_LABELS: Record<Meal, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack or drink',
};

export const FOOD_TAGS = [
  'dairy', 'greasy', 'spicy', 'sugarFree', 'sweetDrinks', 'bigMeal', 'caffeine', 'alcohol', 'grapefruit',
] as const;
export type FoodTag = (typeof FOOD_TAGS)[number];
export const FOOD_TAG_LABELS: Record<FoodTag, string> = {
  dairy: 'Dairy',
  greasy: 'Greasy or fried',
  spicy: 'Spicy',
  sugarFree: 'Sugar-free or diet',
  sweetDrinks: 'Sweet drinks or juice',
  bigMeal: 'Big meal',
  caffeine: 'Caffeine',
  alcohol: 'Alcohol',
  grapefruit: 'Grapefruit',
};

export const SYMPTOMS = [
  'palpitations', 'dizzy', 'shortOfBreath', 'tired', 'cramps', 'nausea', 'bloated', 'thirsty', 'bruising',
] as const;
export type SymptomName = (typeof SYMPTOMS)[number];
export const SYMPTOM_LABELS: Record<SymptomName, { label: string; hint?: string; short: string }> = {
  palpitations: { label: 'Heart racing or fluttering', hint: '(palpitations)', short: 'Heart racing' },
  dizzy: { label: 'Dizzy or lightheaded', short: 'Dizzy' },
  shortOfBreath: { label: 'Short of breath', short: 'Short of breath' },
  tired: { label: 'Very tired or weak', short: 'Very tired' },
  cramps: { label: 'Stomach cramps', short: 'Stomach cramps' },
  nausea: { label: 'Nausea or upset stomach', short: 'Nausea' },
  bloated: { label: 'Bloated', short: 'Bloated' },
  thirsty: { label: 'Very thirsty or dry mouth', short: 'Very thirsty' },
  bruising: { label: 'Unusual bruising or bleeding', short: 'Unusual bruising or bleeding' },
};

export const SEVERITIES = ['mild', 'moderate', 'severe'] as const;
export type Severity = (typeof SEVERITIES)[number];
export const SEVERITY_LABELS: Record<Severity, string> = {
  mild: 'Mild',
  moderate: 'Moderate',
  severe: 'Severe',
};

export const RATINGS = ['good', 'okay', 'rough'] as const;
export type Rating = (typeof RATINGS)[number];
export const RATING_LABELS: Record<Rating, string> = { good: 'Good', okay: 'Okay', rough: 'Rough' };

// ---------------------------------------------------------------------------
// Entries
// ---------------------------------------------------------------------------

export interface BaseEntry {
  id: string;
  date: ISODate;
  /** Local 24-hour time. When timeLabel is set, this is only used for sorting. */
  time: Time24;
  /** Shown in place of the time, e.g. "Morning" for imported rows with no exact time. */
  timeLabel?: string;
  createdAt: string; // full ISO timestamp
  updatedAt: string;
}

export interface BpFields {
  session: Session;
  status: BpStatus;
  /** Required when status is "taken". */
  systolic?: number;
  diastolic?: number;
  pulse?: number;
  afib?: boolean;
  ir?: boolean;
  readings?: ReadingCount;
  /** From the old spreadsheet's "Retries" column. Not asked in the app. */
  retries?: number;
  fingerPulse?: number;
  o2?: number;
  pi?: number;
  notes?: string;
}

export interface StoolFields {
  bristol: BristolType;
  color: StoolColor;
  blood: Blood;
  description?: string;
}

export interface FoodFields {
  meal: Meal;
  text: string;
  tags: FoodTag[];
}

export interface SymptomItem {
  name: SymptomName;
  severity: Severity;
}

export interface SymptomFields {
  items: SymptomItem[];
  other?: string;
  feltFine: boolean;
}

export type BpEntry = BaseEntry & BpFields;
export type StoolEntry = BaseEntry & StoolFields;
export type FoodEntry = BaseEntry & FoodFields;
export type SymptomEntry = BaseEntry & SymptomFields;

export interface EntryKinds {
  bp: BpEntry;
  stool: StoolEntry;
  food: FoodEntry;
  symptoms: SymptomEntry;
}
export type EntryKind = keyof EntryKinds;
export const ENTRY_KINDS: EntryKind[] = ['bp', 'stool', 'food', 'symptoms'];

/** What a screen sends when saving: everything but id and the timestamps. */
export type EntryInput<K extends EntryKind> = Omit<EntryKinds[K], 'id' | 'createdAt' | 'updatedAt'>;

/** An entry tagged with its kind, for mixed lists like "Today so far". */
export type AnyEntry = { [K in EntryKind]: { kind: K; entry: EntryKinds[K] } }[EntryKind];

export interface WaterDay {
  date: ISODate;
  glasses: number;
}

export interface DayReview {
  date: ISODate;
  rating?: Rating;
  confirmed: boolean;
}

/** Longest name Home will greet. */
export const NAME_MAX = 30;

export interface Settings {
  /** What Home calls him: "Hi ___". Typed in on first open. */
  name?: string;
  rememberedEmail?: string;
  /** ISO timestamp of the last backup file made. */
  lastBackupAt?: string;
  /** The build of the app that last ran, to notice updates. */
  appBuild?: string;
  /** Set when the app was updated; the next save then asks him to back up. */
  backupAfterUpdate?: boolean;
}

export interface DayEntries {
  bp: BpEntry[];
  stool: StoolEntry[];
  food: FoodEntry[];
  symptoms: SymptomEntry[];
}
