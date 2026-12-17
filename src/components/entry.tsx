// Shared pieces for the four entry screens (blood pressure, bowel movement, food,
// and symptoms), in both "new" and "edit" form. The edit form follows FoodEdit.html:
// an orange note at the top, Cancel, "Save changes", and "Delete this entry".

import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import {
  addDays, formatTime, isISODate, isTime24, nowTime, relativeDay, sessionForTime, shortDate, todayISO,
  type ISODate, type Time24,
} from '../lib/dates';
import {
  addEntry, deleteEntry, entriesInRange, getEntry, onDataChange, updateEntry, ValidationError,
} from '../db/repo';
import type { EntryInput, EntryKind, EntryKinds, Session } from '../db/types';
import { afterSave } from '../db/backup';
import type { FieldErrors } from '../db/validate';
import { bpSummary, entryWhen, foodSummary, mealName, stoolSummary, symptomSummary } from '../lib/summary';
import { href, navigate } from '../router';
import {
  BackLink, ChoiceGroup, Screen, ConfirmDialog, DeleteButton, EditBanner, MiniLog, Modal, ScreenTitle, showToast,
  type MiniLogRow,
} from './ui';
import { ChevronLeft, ChevronRight } from './icons';

// ---- Where to go back to ------------------------------------------------------------

/** The screen to return to after saving or cancelling. Only app paths are allowed. */
export function backPath(query: URLSearchParams): string {
  const b = query.get('back');
  return b && /^\/[\w\-/]*$/.test(b) ? b : '/';
}

export function backLabel(back: string): string {
  return back.startsWith('/day') ? 'My day' : 'Home';
}

export function goBack(back: string): void {
  navigate(back);
}

// ---- Loading ----------------------------------------------------------------------------

export type Loaded<T> = { state: 'loading' } | { state: 'missing' } | { state: 'ready'; entry: T };

/** Load one saved entry for an edit screen. */
export function useEntry<K extends EntryKind>(kind: K, id: string | undefined): Loaded<EntryKinds[K]> | null {
  const [loaded, setLoaded] = useState<Loaded<EntryKinds[K]> | null>(id ? { state: 'loading' } : null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    getEntry(kind, id).then((entry) => {
      if (live) setLoaded(entry ? { state: 'ready', entry } : { state: 'missing' });
    });
    return () => { live = false; };
  }, [kind, id]);
  return loaded;
}

/** Entries of one kind on a date, kept up to date as things are saved. */
export function useDayList<K extends EntryKind>(kind: K, date: ISODate): EntryKinds[K][] {
  const [list, setList] = useState<EntryKinds[K][]>([]);
  useEffect(() => {
    let live = true;
    const load = () => entriesInRange(kind, date, date).then((l) => { if (live) setList(l); });
    load();
    const off = onDataChange(load);
    return () => { live = false; off(); };
  }, [kind, date]);
  return list;
}

// ---- When -------------------------------------------------------------------------------

export interface When {
  date: ISODate;
  time: Time24;
  /** Blood pressure only. */
  session?: Session;
}

/**
 * Starting date and time for a new entry. Normally right now. When opened for an
 * earlier day (?date=...), it uses a typical time for that day, which he can change.
 */
export function initialWhen(kind: EntryKind, query: URLSearchParams): When {
  const today = todayISO();
  const qDate = query.get('date');
  const date = qDate && isISODate(qDate) && qDate <= today ? qDate : today;
  const qSession = query.get('session');
  const wantSession: Session | undefined = qSession === 'AM' || qSession === 'PM' ? qSession : undefined;

  let time: Time24;
  if (date === today && !wantSession) time = nowTime();
  else if (kind === 'bp') time = wantSession === 'AM' ? '08:00' : '20:00';
  else time = '12:00';
  if (date === today && wantSession && sessionForTime(nowTime()) === wantSession) time = nowTime();

  return kind === 'bp' ? { date, time, session: wantSession ?? sessionForTime(time) } : { date, time };
}

export function whenFromEntry(e: { date: ISODate; time: Time24; session?: Session }): When {
  return e.session ? { date: e.date, time: e.time, session: e.session } : { date: e.date, time: e.time };
}

const sessionWord = (s: Session) => (s === 'AM' ? 'AM' : 'PM');

/** "Fri 11/27 · 2:30 PM", or "Fri 11/27 · PM" for blood pressure. */
export function whenText(w: When, timeLabel?: string): string {
  const day = shortDate(w.date);
  if (w.session) return `${day} · ${sessionWord(w.session)}`;
  return `${day} · ${timeLabel ?? formatTime(w.time)}`;
}

/** Title, back link, and date line at the top of every entry screen. */
export function EntryHeader({
  editing, title, when, timeLabel, back, onChangeWhen,
}: {
  editing: boolean;
  title: string;
  when: When;
  timeLabel?: string;
  back: string;
  onChangeWhen: () => void;
}) {
  return (
    <>
      {editing && <EditBanner />}
      <BackLink to={href(back)} label={editing ? 'Cancel' : backLabel(back)} />
      <ScreenTitle
        title={title}
        sub={whenText(when, timeLabel)}
        action={
          <button type="button" class="text-link" onClick={onChangeWhen}>
            {when.session ? 'Change date' : 'Change time'}
          </button>
        }
      />
    </>
  );
}

/**
 * Change the date and time of an entry. Days step one at a time like the water
 * screen, and can't go past today. Blood pressure also picks morning or evening.
 */
export function WhenDialog({
  open, when, onDone, onCancel,
}: { open: boolean; when: When; onDone: (w: When) => void; onCancel: () => void }) {
  const isBp = when.session !== undefined;
  // The form inside is only mounted while open, so it always starts from `when`.
  return (
    <Modal open={open} title={isBp ? 'Change the date' : 'Change the date and time'} onClose={onCancel}>
      <WhenForm when={when} onDone={onDone} onCancel={onCancel} />
    </Modal>
  );
}

function WhenForm({ when, onDone, onCancel }: { when: When; onDone: (w: When) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(when);
  const today = todayISO();
  const rel = relativeDay(draft.date, today);
  const isBp = when.session !== undefined;
  const timeOk = isTime24(draft.time);

  return (
    <>
      <div class="day-stepper">
        <button
          type="button"
          class="day-stepper__btn"
          aria-label="Previous day"
          onClick={() => setDraft({ ...draft, date: addDays(draft.date, -1) })}
        >
          <ChevronLeft size={24} color="var(--text)" />
        </button>
        <div class="day-stepper__day" aria-live="polite">
          <span class="day-stepper__date">{shortDate(draft.date)}</span>
          {rel && <span class="day-stepper__rel">{rel}</span>}
        </div>
        <button
          type="button"
          class="day-stepper__btn"
          aria-label="Next day"
          disabled={draft.date >= today}
          onClick={() => setDraft({ ...draft, date: addDays(draft.date, 1) })}
        >
          <ChevronRight size={24} color={draft.date >= today ? 'var(--disabled-text)' : 'var(--text)'} />
        </button>
      </div>

      {isBp && (
        <ChoiceGroup
          question="Which reading?"
          options={[
            { value: 'AM' as Session, label: 'Morning (AM)' },
            { value: 'PM' as Session, label: 'Evening (PM)' },
          ]}
          value={draft.session}
          onChange={(session) => setDraft({ ...draft, session })}
        />
      )}

      <label class="time-field">
        <span class="question">Time</span>
        <input
          type="time"
          value={draft.time}
          aria-invalid={timeOk ? undefined : 'true'}
          onInput={(e) => {
            const time = e.currentTarget.value;
            // Changing the time also moves a BP reading to morning or evening.
            setDraft(isBp && isTime24(time) ? { ...draft, time, session: sessionForTime(time) } : { ...draft, time });
          }}
        />
      </label>

      <button type="button" class="btn btn--primary btn--confirm" disabled={!timeOk} onClick={() => onDone(draft)}>
        Done
      </button>
      <button type="button" class="btn btn--outline-dark" onClick={onCancel}>Cancel</button>
    </>
  );
}

// ---- Saving and deleting ---------------------------------------------------------------

/** Bring the first error on screen so he sees what needs fixing. */
export function scrollToFirstError(): void {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>('[aria-invalid="true"], .field-error');
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (el?.matches('input, textarea')) el.focus({ preventScroll: true });
  });
}

/**
 * Save a new entry (id undefined) or save changes. On a problem it shows the
 * errors and returns null; on success it shows "Saved" and returns the entry.
 */
export async function saveEntry<K extends EntryKind>(
  kind: K,
  id: string | undefined,
  input: EntryInput<K>,
  setErrors: (e: FieldErrors) => void,
  message = 'Saved',
): Promise<EntryKinds[K] | null> {
  try {
    const saved = id ? await updateEntry(kind, id, input) : await addEntry(kind, input);
    setErrors({});
    showToast(message);
    // Must finish before the screen changes, so the next screen can ask for a backup.
    await afterSave().catch((e) => console.error(e));
    return saved;
  } catch (err) {
    if (err instanceof ValidationError) {
      setErrors(err.errors);
      scrollToFirstError();
      return null;
    }
    showToast('Something went wrong. Try again.');
    throw err;
  }
}

/** "Delete this entry" with an "Are you sure?" question first. */
export function DeleteEntry({ kind, id, back }: { kind: EntryKind; id: string; back: string }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <DeleteButton onClick={() => setAsking(true)} />
      <div class="delete-note">Delete will ask "Are you sure?" first.</div>
      <ConfirmDialog
        open={asking}
        title="Delete this entry?"
        confirmLabel="Yes, delete it"
        cancelLabel="No, keep it"
        danger
        onCancel={() => setAsking(false)}
        onConfirm={async () => {
          setAsking(false);
          await deleteEntry(kind, id);
          showToast('Deleted');
          goBack(back);
        }}
      >
        <p>Are you sure? This can't be undone.</p>
      </ConfirmDialog>
    </>
  );
}

// ---- The list at the bottom ---------------------------------------------------------------

const NOUNS: Record<EntryKind, string> = {
  bp: 'readings',
  stool: 'bowel movements',
  food: 'food',
  symptoms: 'symptoms',
};

function rowFor<K extends EntryKind>(kind: K, e: EntryKinds[K]): Pick<MiniLogRow, 'when' | 'what'> {
  const when = entryWhen(e);
  switch (kind) {
    case 'bp': return { when, what: bpSummary(e as EntryKinds['bp']) };
    case 'stool': return { when, what: stoolSummary(e as EntryKinds['stool']) };
    case 'food': return { when: `${when} · ${mealName(e as EntryKinds['food'])}`, what: foodSummary(e as EntryKinds['food']) };
    default: return { when, what: symptomSummary(e as EntryKinds['symptoms']) };
  }
}

/**
 * Other entries of the same kind on the same day, each with an Edit link.
 * "Earlier today" on a new entry, "Other food today" when editing.
 */
export function EntryMiniLog({
  kind, date, excludeId, editing, back,
}: { kind: EntryKind; date: ISODate; excludeId?: string; editing: boolean; back: string }) {
  const list = useDayList(kind, date).filter((e) => e.id !== excludeId);
  const today = todayISO();
  const onDay = date === today ? 'today' : `on ${shortDate(date)}`;
  const title = editing
    ? `Other ${NOUNS[kind]} ${onDay}`
    : date === today ? 'Earlier today' : `Already logged on ${shortDate(date)}`;
  const rows: MiniLogRow[] = list.map((e) => {
    const r = rowFor(kind, e);
    return {
      key: e.id,
      ...r,
      editHref: href(`/${kind}/edit/${e.id}`, { back: back === '/' ? undefined : back }),
      editLabel: `Edit ${r.when}, ${r.what}`,
    };
  });
  return <MiniLog title={title} rows={rows} />;
}

/** Shown on an edit screen when the entry no longer exists. */
export function EntryGone({ back }: { back: string }) {
  return (
    <>
      <BackLink to={href(back)} label={backLabel(back)} />
      <ScreenTitle title="This entry is gone" sub="It may have been deleted." />
    </>
  );
}

/**
 * New entry when id is undefined; otherwise loads the entry, then renders the form.
 * Keyed by id so moving between entries starts a fresh form.
 */
export function EntryRoute<K extends EntryKind>({
  kind, id, back, render,
}: {
  kind: K;
  id?: string;
  back: string;
  render: (entry: EntryKinds[K] | undefined) => JSX.Element;
}) {
  const loaded = useEntry(kind, id);
  if (!id) return render(undefined);
  if (!loaded || loaded.state === 'loading') return <Screen>{null}</Screen>;
  if (loaded.state === 'missing') return <Screen><EntryGone back={back} /></Screen>;
  return <div key={id}>{render(loaded.entry)}</div>;
}
