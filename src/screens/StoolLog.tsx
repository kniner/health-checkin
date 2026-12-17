// Log a bowel movement (mockups/StoolLog.html), and editing a saved one.

import { useState } from 'preact/hooks';
import { Card, ChoiceGroup, ConfirmDialog, SaveButton, Screen, TextField } from '../components/ui';
import {
  DeleteEntry, EntryHeader, EntryMiniLog, EntryRoute, WhenDialog, goBack, initialWhen, saveEntry,
  whenFromEntry, type When,
} from '../components/entry';
import {
  BLOOD_LABELS, BLOOD_OPTIONS, BRISTOL_LABELS, BRISTOL_TYPES, STOOL_COLORS, STOOL_COLOR_LABELS,
  STOOL_COLOR_SWATCHES, type Blood, type BristolType, type StoolColor, type StoolEntry, type StoolFields,
} from '../db/types';
import type { FieldErrors } from '../db/validate';
import { listJoin } from '../lib/summary';

/** Reasons to remind him to call his doctor, since he takes a blood thinner. Empty if none. */
export function doctorReasons(s: Pick<StoolFields, 'color' | 'blood'>): string[] {
  const reasons: string[] = [];
  if (s.color === 'black') reasons.push('it was black');
  if (s.color === 'red') reasons.push('it was red or maroon');
  if (s.blood === 'streaks') reasons.push('there were streaks of blood on the paper');
  if (s.blood === 'mixed') reasons.push('there was blood mixed in');
  if (s.blood === 'tar') reasons.push('it was black and sticky (tar)');
  return reasons;
}

export function StoolLog({ id, query, back }: { id?: string; query: URLSearchParams; back: string }) {
  return (
    <EntryRoute kind="stool" id={id} back={back} render={(entry) => <StoolForm entry={entry} query={query} back={back} />} />
  );
}

function StoolForm({ entry, query, back }: { entry?: StoolEntry; query: URLSearchParams; back: string }) {
  const editing = !!entry;
  const [when, setWhen] = useState<When>(() => (entry ? whenFromEntry(entry) : initialWhen('stool', query)));
  const [changingWhen, setChangingWhen] = useState(false);
  const [bristol, setBristol] = useState<BristolType | undefined>(entry?.bristol);
  const [color, setColor] = useState<StoolColor | undefined>(entry ? entry.color : 'brown');
  const [blood, setBlood] = useState<Blood | undefined>(entry ? entry.blood : 'none');
  const [description, setDescription] = useState(entry?.description ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [reminder, setReminder] = useState<string[] | null>(null);

  const save = async () => {
    const saved = await saveEntry('stool', entry?.id, {
      date: when.date,
      time: when.time,
      timeLabel: entry && entry.date === when.date && entry.time === when.time ? entry.timeLabel : undefined,
      bristol: bristol!,
      color: color!,
      blood: blood!,
      description,
    }, setErrors);
    if (!saved) return;
    const reasons = doctorReasons(saved);
    if (reasons.length) setReminder(reasons);
    else goBack(back);
  };

  return (
    <Screen>
      <EntryHeader
        editing={editing}
        title={editing ? 'Edit bowel movement' : 'Log a bowel movement'}
        when={when}
        timeLabel={entry && entry.date === when.date && entry.time === when.time ? entry.timeLabel : undefined}
        back={back}
        onChangeWhen={() => setChangingWhen(true)}
      />

      <Card tight>
        <ChoiceGroup
          question="Which looks most like it?"
          questionClass="question question--lg"
          options={BRISTOL_TYPES.map((t) => ({
            value: t,
            ariaLabel: `Type ${t}: ${BRISTOL_LABELS[t]}`,
            label: (
              <>
                <span class="bristol__num" aria-hidden="true">{t}</span>
                <span class="bristol__text">{BRISTOL_LABELS[t]}</span>
              </>
            ),
          }))}
          value={bristol}
          onChange={setBristol}
          columns={1}
          gapSm
          choiceClass="choice--row"
          error={errors.bristol}
        />
      </Card>

      <Card tight>
        <ChoiceGroup
          question="What color was it?"
          questionClass="question question--lg"
          options={STOOL_COLORS.map((c) => ({
            value: c,
            ariaLabel: STOOL_COLOR_LABELS[c],
            label: (
              <>
                <span class="swatch" style={{ background: STOOL_COLOR_SWATCHES[c] }} aria-hidden="true" />
                <span>{STOOL_COLOR_LABELS[c]}</span>
              </>
            ),
          }))}
          value={color}
          onChange={setColor}
          gapSm
          choiceClass="choice--row choice--swatch"
          error={errors.color}
        />
        <div style={{ marginTop: '6px' }}>
          <ChoiceGroup
            question="Any blood?"
            questionClass="question question--lg"
            options={BLOOD_OPTIONS.map((b) => ({ value: b, label: BLOOD_LABELS[b] }))}
            value={blood}
            onChange={setBlood}
            gapSm
            choiceClass="choice--sm choice--light"
            error={errors.blood}
          />
        </div>
        <div class="hint">
          If you pick Black, Red, or any blood, the app will remind you to call your doctor, since you take a blood
          thinner.
        </div>
      </Card>

      <Card>
        <TextField
          label="Describe it (optional)"
          value={description}
          onInput={setDescription}
          placeholder="e.g. small amount, urgent"
        />
      </Card>

      <SaveButton onClick={save}>{editing ? 'Save changes' : 'Save'}</SaveButton>

      {editing && <DeleteEntry kind="stool" id={entry!.id} back={back} />}

      <EntryMiniLog kind="stool" date={when.date} excludeId={entry?.id} editing={editing} back={back} />

      <WhenDialog
        open={changingWhen}
        when={when}
        onCancel={() => setChangingWhen(false)}
        onDone={(w) => { setWhen(w); setChangingWhen(false); }}
      />

      <ConfirmDialog
        open={reminder !== null}
        title="Call your doctor"
        confirmLabel="OK"
        onConfirm={() => { setReminder(null); goBack(back); }}
        onCancel={() => { setReminder(null); goBack(back); }}
      >
        <p>Your entry is saved.</p>
        <p>
          You said {listJoin(reminder ?? [])}. Because you take a blood thinner, call your doctor to let them know.
        </p>
      </ConfirmDialog>
    </Screen>
  );
}
