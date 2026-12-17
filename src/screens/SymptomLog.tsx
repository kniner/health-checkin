// How are you feeling? (mockups/SymptomLog.html), the "feel fine" question
// (SymptomConfirm.html), and editing a saved entry (SymptomEdit.html).
// A new check-in always opens with nothing checked.

import { useState } from 'preact/hooks';
import {
  Card, ChoiceGroup, ConfirmDialog, FieldError, SaveButton, Screen, SecondaryButton, TextField,
} from '../components/ui';
import { Check } from '../components/icons';
import {
  DeleteEntry, EntryHeader, EntryMiniLog, EntryRoute, WhenDialog, goBack, initialWhen, saveEntry,
  whenFromEntry, type When,
} from '../components/entry';
import {
  SEVERITIES, SEVERITY_LABELS, SYMPTOMS, SYMPTOM_LABELS,
  type EntryInput, type Severity, type SymptomEntry, type SymptomName,
} from '../db/types';
import type { FieldErrors } from '../db/validate';
import { listJoin } from '../lib/summary';

/** Picked symptoms. A symptom is picked even before "How bad?" is answered. */
type Picked = Partial<Record<SymptomName, Severity | null>>;

export function SymptomLog({ id, query, back }: { id?: string; query: URLSearchParams; back: string }) {
  return (
    <EntryRoute kind="symptoms" id={id} back={back} render={(entry) => <SymptomForm entry={entry} query={query} back={back} />} />
  );
}

function SymptomForm({ entry, query, back }: { entry?: SymptomEntry; query: URLSearchParams; back: string }) {
  const editing = !!entry;
  const [when, setWhen] = useState<When>(() => (entry ? whenFromEntry(entry) : initialWhen('symptoms', query)));
  const [changingWhen, setChangingWhen] = useState(false);
  const [picked, setPicked] = useState<Picked>(() =>
    Object.fromEntries((entry?.items ?? []).map((i) => [i.name, i.severity])),
  );
  const [other, setOther] = useState(entry?.other ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [askFine, setAskFine] = useState(false);

  const pickedNames = SYMPTOMS.filter((n) => n in picked);
  const timeLabel = entry && entry.date === when.date && entry.time === when.time ? entry.timeLabel : undefined;

  const toggle = (name: SymptomName) => {
    const next = { ...picked };
    if (name in next) delete next[name];
    else next[name] = null;
    setPicked(next);
  };

  const base = () => ({ date: when.date, time: when.time, timeLabel });

  const save = async () => {
    // Editing an "I feel fine" entry without checking anything keeps it as feeling fine.
    const stillFine = editing && entry!.feltFine && !pickedNames.length && !other.trim();
    const input = {
      ...base(),
      items: pickedNames.map((name) => ({ name, severity: picked[name] })),
      other,
      feltFine: stillFine,
    } as EntryInput<'symptoms'>;
    if (await saveEntry('symptoms', entry?.id, input, setErrors)) goBack(back);
  };

  const saveFine = async () => {
    setAskFine(false);
    setPicked({});
    setOther('');
    const input: EntryInput<'symptoms'> = { ...base(), items: [], feltFine: true };
    if (await saveEntry('symptoms', entry?.id, input, setErrors, 'Saved: feeling fine')) goBack(back);
  };

  const onFeelFine = () => {
    if (pickedNames.length || other.trim()) setAskFine(true);
    else void saveFine();
  };

  // Symptom names contain "or", so two of them get a comma too, as in the mockup:
  // "heart racing or fluttering, and stomach cramps".
  const names = pickedNames.map((n) => SYMPTOM_LABELS[n].label.toLowerCase());
  const pickedText = names.length === 2 ? `${names[0]}, and ${names[1]}` : listJoin(names);

  return (
    <Screen>
      <EntryHeader
        editing={editing}
        title={editing ? 'Edit symptoms' : 'How are you feeling?'}
        when={when}
        timeLabel={timeLabel}
        back={back}
        onChangeWhen={() => setChangingWhen(true)}
      />

      <Card class="card--symptoms">
        <div class="question question--lg" id="symptoms-q">Tap anything you're feeling</div>
        {editing && entry!.feltFine && !pickedNames.length && (
          <div class="hint">You said you felt fine. Tap anything you're feeling to change that.</div>
        )}
        <div class="symptoms" role="group" aria-labelledby="symptoms-q">
          {SYMPTOMS.map((name) => {
            const on = name in picked;
            const { label, hint } = SYMPTOM_LABELS[name];
            return (
              <div class={on ? 'symptom symptom--on' : 'symptom'} key={name}>
                <button type="button" class="symptom__toggle" aria-pressed={on} onClick={() => toggle(name)}>
                  <span class="symptom__box" aria-hidden="true">{on && <Check color="#FFFFFF" />}</span>
                  <span class="symptom__label">
                    <span class="symptom__name">{label}</span>
                    {hint && <span class="symptom__hint">{hint}</span>}
                  </span>
                </button>
                {on && (
                  <div class="symptom__severity">
                    <ChoiceGroup
                      question={<>How bad?<span class="sr-only"> {label}</span></>}
                      options={SEVERITIES.map((s) => ({ value: s, label: SEVERITY_LABELS[s] }))}
                      value={picked[name] ?? undefined}
                      onChange={(s) => setPicked({ ...picked, [name]: s })}
                      columns={3}
                      gapSm
                      choiceClass="choice--solid"
                      error={errors[`severity.${name}`]}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {errors.items && <FieldError>{errors.items}</FieldError>}
      </Card>

      <TextField
        label="Anything else? (optional)"
        value={other}
        onInput={setOther}
        multiline
        placeholder="e.g. started after lunch, lasted about 10 minutes"
      />

      <SaveButton onClick={save}>{editing ? 'Save changes' : 'Save'}</SaveButton>

      {editing ? (
        <DeleteEntry kind="symptoms" id={entry!.id} back={back} />
      ) : (
        <SecondaryButton onClick={onFeelFine}>I feel fine today</SecondaryButton>
      )}

      <div class="alert-911">
        <div class="alert-911__title">Call 911 right away for</div>
        <div class="alert-911__body">
          chest pain or pressure, fainting, or sudden weakness, numbness, or trouble speaking or seeing.
        </div>
      </div>

      <EntryMiniLog kind="symptoms" date={when.date} excludeId={entry?.id} editing={editing} back={back} />

      <WhenDialog
        open={changingWhen}
        when={when}
        onCancel={() => setChangingWhen(false)}
        onDone={(w) => { setWhen(w); setChangingWhen(false); }}
      />

      <ConfirmDialog
        open={askFine}
        title="Feeling fine after all?"
        confirmLabel="Yes, clear them"
        cancelLabel="No, go back"
        onConfirm={saveFine}
        onCancel={() => setAskFine(false)}
      >
        {pickedNames.length ? (
          <p>
            You tapped <strong>{pickedNames.length === 1 ? '1 symptom' : `${pickedNames.length} symptoms`}</strong>:{' '}
            {pickedText}.
          </p>
        ) : (
          <p>You wrote something under "Anything else?".</p>
        )}
        <p>Do you want to clear {pickedNames.length > 1 ? 'them' : 'it'} and save "feeling fine" instead?</p>
      </ConfirmDialog>
    </Screen>
  );
}
