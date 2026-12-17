// Blood pressure check-in (mockups/BPCheckin.html), and editing a saved reading.

import { useState } from 'preact/hooks';
import {
  Card, ChoiceGroup, ConfirmDialog, NumberField, SaveButton, Screen, TextField, parseNum,
} from '../components/ui';
import { ChevronDown, ChevronUp, Alert } from '../components/icons';
import {
  DeleteEntry, EntryHeader, EntryMiniLog, EntryRoute, WhenDialog, goBack, initialWhen, saveEntry,
  whenFromEntry, type When,
} from '../components/entry';
import {
  BP_STATUS_LABELS, type BpEntry, type BpStatus, type EntryInput, type ReadingCount,
} from '../db/types';
import type { FieldErrors } from '../db/validate';
import { shortDate } from '../lib/dates';

const numText = (n: number | undefined) => (n === undefined ? '' : String(n));

export function BpCheckin({ id, query, back }: { id?: string; query: URLSearchParams; back: string }) {
  return (
    <EntryRoute kind="bp" id={id} back={back} render={(entry) => <BpForm entry={entry} query={query} back={back} />} />
  );
}

function BpForm({ entry, query, back }: { entry?: BpEntry; query: URLSearchParams; back: string }) {
  const editing = !!entry;
  const [when, setWhen] = useState<When>(() => (entry ? whenFromEntry(entry) : initialWhen('bp', query)));
  const [changingWhen, setChangingWhen] = useState(false);

  const [sys, setSys] = useState(numText(entry?.systolic));
  const [dia, setDia] = useState(numText(entry?.diastolic));
  const [pulse, setPulse] = useState(numText(entry?.pulse));
  const [afib, setAfib] = useState(entry?.afib);
  const [ir, setIr] = useState(entry?.ir);
  const [readings, setReadings] = useState<ReadingCount | undefined>(entry?.readings);

  const [fingerOpen, setFingerOpen] = useState(true);
  const [fingerPulse, setFingerPulse] = useState(numText(entry?.fingerPulse));
  const [o2, setO2] = useState(numText(entry?.o2));
  const [pi, setPi] = useState(numText(entry?.pi));

  const [notes, setNotes] = useState(entry?.notes ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [askStatus, setAskStatus] = useState<Exclude<BpStatus, 'taken'> | null>(null);

  const piNum = parseNum(pi);
  const typedNumbers = [sys, dia, pulse, fingerPulse, o2, pi].some((v) => v.trim());
  const sessionName = when.session === 'AM' ? 'morning' : 'evening';

  const base = () => ({
    date: when.date,
    time: when.time,
    timeLabel: entry && entry.date === when.date && entry.time === when.time ? entry.timeLabel : undefined,
    session: when.session!,
    notes,
    retries: entry?.retries,
  });

  /** Numbers that don't parse are sent as NaN so the check says "looks off" instead of "enter". */
  const num = (s: string) => (s.trim() ? parseNum(s) ?? NaN : undefined);

  const saveReading = async () => {
    const input: EntryInput<'bp'> = {
      ...base(),
      status: 'taken',
      systolic: num(sys),
      diastolic: num(dia),
      pulse: num(pulse),
      afib,
      ir,
      readings,
      fingerPulse: num(fingerPulse),
      o2: num(o2),
      pi: num(pi),
    };
    if (await saveEntry('bp', entry?.id, input, setErrors)) goBack(back);
  };

  const saveStatus = async (status: Exclude<BpStatus, 'taken'>) => {
    setAskStatus(null);
    const input: EntryInput<'bp'> = { ...base(), status };
    if (await saveEntry('bp', entry?.id, input, setErrors, `Saved: ${BP_STATUS_LABELS[status]}`)) goBack(back);
  };

  return (
    <Screen>
      <EntryHeader
        editing={editing}
        title={editing ? 'Edit reading' : 'Blood pressure check-in'}
        when={when}
        back={back}
        onChangeWhen={() => setChangingWhen(true)}
      />

      <Card>
        <div class="grid-3">
          <NumberField label="Top number" value={sys} onInput={setSys} error={errors.systolic} />
          <NumberField label="Bottom number" value={dia} onInput={setDia} error={errors.diastolic} />
          <NumberField label="Pulse" value={pulse} onInput={setPulse} error={errors.pulse} />
        </div>

        <ChoiceGroup
          question="Did the screen show AFib?"
          options={[{ value: true, label: 'Yes' }, { value: false, label: 'No' }]}
          value={afib}
          onChange={setAfib}
        />
        <ChoiceGroup
          question="Did it show irregular heartbeat (IR)?"
          options={[{ value: true, label: 'Yes' }, { value: false, label: 'No' }]}
          value={ir}
          onChange={setIr}
        />
        <ChoiceGroup
          question="How many readings did it take?"
          options={([1, 2, 3, 'many'] as ReadingCount[]).map((v) => ({ value: v, label: v === 'many' ? 'Many' : String(v) }))}
          value={readings}
          onChange={setReadings}
          columns={4}
          gapSm
          choiceClass="choice--sm"
        />
      </Card>

      <section class="panel">
        <button
          type="button"
          class="panel__toggle"
          aria-expanded={fingerOpen}
          aria-controls="finger-monitor"
          onClick={() => setFingerOpen(!fingerOpen)}
        >
          <span class="panel__title">
            <span class="panel__dot" />
            <span class="panel__name">Finger monitor</span>
            <span class="panel__note">optional</span>
          </span>
          {fingerOpen ? <ChevronUp color="var(--text)" /> : <ChevronDown color="var(--text)" />}
        </button>
        {fingerOpen && (
          <div class="panel__body" id="finger-monitor">
            <div class="panel__intro">From the clip-on monitor. Leave blank if you didn't use it.</div>
            <div class="grid-3">
              <NumberField label="Pulse" value={fingerPulse} onInput={setFingerPulse} placeholder="–" error={errors.fingerPulse} />
              <NumberField label="Oxygen (O2 %)" value={o2} onInput={setO2} placeholder="–" error={errors.o2} />
              <NumberField label="PI %" value={pi} onInput={setPi} placeholder="–" decimal error={errors.pi} />
            </div>
            <div class="hint">PI is the signal strength, shown as a %. Under 0.4 means a weak reading; try again with a warm hand.</div>
            {piNum !== undefined && piNum < 0.4 && !errors.pi && (
              <div class="weak-reading" role="status">
                <Alert color="var(--warn-text)" />
                <span>This PI is under 0.4, so this may be a weak reading.</span>
              </div>
            )}
          </div>
        )}
      </section>

      <TextField label="Notes (optional)" value={notes} onInput={setNotes} multiline />

      <SaveButton onClick={saveReading}>{editing ? 'Save changes' : 'Save reading'}</SaveButton>

      <ChoiceGroup
        question="Didn't take a reading?"
        questionClass="no-reading__q"
        options={(['hunting', 'forgot', 'skipped'] as const).map((s) => ({ value: s, label: BP_STATUS_LABELS[s] }))}
        value={entry && entry.status !== 'taken' ? entry.status : undefined}
        onChange={setAskStatus}
        columns={3}
        gapSm
        choiceClass="choice--sm choice--status"
      />

      {editing && <DeleteEntry kind="bp" id={entry!.id} back={back} />}

      <EntryMiniLog kind="bp" date={when.date} excludeId={entry?.id} editing={editing} back={back} />

      <WhenDialog
        open={changingWhen}
        when={when}
        onCancel={() => setChangingWhen(false)}
        onDone={(w) => { setWhen(w); setChangingWhen(false); }}
      />

      <ConfirmDialog
        open={askStatus !== null}
        title="No reading this time?"
        confirmLabel="Yes, save it"
        cancelLabel="No, go back"
        onConfirm={() => askStatus && saveStatus(askStatus)}
        onCancel={() => setAskStatus(null)}
      >
        <p>
          This saves <strong>"{askStatus && BP_STATUS_LABELS[askStatus]}"</strong> for the {sessionName} reading
          on {shortDate(when.date)}.
        </p>
        {typedNumbers && <p>The numbers you typed won't be saved.</p>}
      </ConfirmDialog>
    </Screen>
  );
}
