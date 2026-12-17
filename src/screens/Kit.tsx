// Dev-only page that shows every shared building block, laid out like the BP
// mockup, so they can be checked against the designs. Not included in the build.

import { useState } from 'preact/hooks';
import {
  BackLink, Card, ChoiceGroup, ConfirmDialog, DeleteButton, EditBanner, MiniLog, MultiChoiceGroup,
  NumberField, SaveButton, Screen, ScreenTitle, TextField, WarnBanner, parseNum, showToast,
} from '../components/ui';
import { FOOD_TAGS, FOOD_TAG_LABELS, type FoodTag, type ReadingCount } from '../db/types';
import { validateEntry } from '../db/validate';

export function Kit() {
  const [sys, setSys] = useState('95');
  const [dia, setDia] = useState('74');
  const [pulse, setPulse] = useState('');
  const [afib, setAfib] = useState<boolean>();
  const [readings, setReadings] = useState<ReadingCount>(2);
  const [tags, setTags] = useState<FoodTag[]>(['caffeine']);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);

  const save = () => {
    const r = validateEntry('bp', {
      date: '2026-11-27', time: '20:00', session: 'PM', status: 'taken',
      systolic: parseNum(sys), diastolic: parseNum(dia), pulse: parseNum(pulse), afib, readings,
    });
    setErrors(r.ok ? {} : r.errors);
    if (r.ok) showToast('Saved');
  };

  return (
    <Screen>
      <EditBanner />
      <BackLink to="#/" label="Home" />
      <ScreenTitle
        title="Building blocks"
        sub="Fri 11/27 · PM"
        action={<button type="button" class="text-link">Change date</button>}
      />
      <WarnBanner title="Evening blood pressure" body="Not done yet" actionLabel="Do it now" actionHref="#/kit" />
      <Card>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px', alignItems: 'start' }}>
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
          question="How many readings did it take?"
          options={[1, 2, 3, 'many'].map((v) => ({ value: v as ReadingCount, label: v === 'many' ? 'Many' : String(v) }))}
          value={readings}
          onChange={setReadings}
          columns={4}
          gapSm
          choiceClass="choice--sm"
        />
      </Card>
      <Card>
        <MultiChoiceGroup
          question="Did it have any of these?"
          options={FOOD_TAGS.map((t) => ({ value: t, label: FOOD_TAG_LABELS[t] }))}
          values={tags}
          onChange={setTags}
          columns="wrap"
          choiceClass="choice--pill"
        />
      </Card>
      <TextField label="Notes (optional)" value={notes} onInput={setNotes} multiline />
      <SaveButton onClick={save}>Save reading</SaveButton>
      <DeleteButton onClick={() => setConfirm(true)} />
      <MiniLog
        title="Earlier today"
        rows={[{ key: '1', when: '9:30 AM', what: '95/74 · pulse 80', editHref: '#/kit', editLabel: 'Edit 9:30 AM reading' }]}
      />
      <ConfirmDialog
        open={confirm}
        title="Delete this entry?"
        confirmLabel="Yes, delete it"
        cancelLabel="No, keep it"
        danger
        onConfirm={() => { setConfirm(false); showToast('Deleted'); }}
        onCancel={() => setConfirm(false)}
      >
        <p>This can't be undone.</p>
      </ConfirmDialog>
    </Screen>
  );
}
