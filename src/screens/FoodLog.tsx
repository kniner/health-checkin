// Log food (mockups/FoodLog.html), and editing a saved meal (mockups/FoodEdit.html).

import { useState } from 'preact/hooks';
import { Card, ChoiceGroup, MultiChoiceGroup, SaveButton, Screen, TextField } from '../components/ui';
import {
  DeleteEntry, EntryHeader, EntryMiniLog, EntryRoute, WhenDialog, goBack, initialWhen, saveEntry,
  whenFromEntry, type When,
} from '../components/entry';
import {
  FOOD_TAGS, FOOD_TAG_LABELS, MEALS, MEAL_LABELS, type FoodEntry, type FoodTag, type Meal,
} from '../db/types';
import type { FieldErrors } from '../db/validate';
import type { Time24 } from '../lib/dates';

/** A starting guess from the time of day. He can change it with one tap. */
export function mealForTime(time: Time24): Meal {
  const h = Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60;
  if (h >= 4 && h < 11) return 'breakfast';
  if (h >= 11 && h < 15.5) return 'lunch';
  if (h >= 15.5 && h < 21) return 'dinner';
  return 'snack';
}

const editTitle = (meal: Meal) => `Edit ${meal === 'snack' ? 'snack or drink' : MEAL_LABELS[meal].toLowerCase()}`;

export function FoodLog({ id, query, back }: { id?: string; query: URLSearchParams; back: string }) {
  return (
    <EntryRoute kind="food" id={id} back={back} render={(entry) => <FoodForm entry={entry} query={query} back={back} />} />
  );
}

function FoodForm({ entry, query, back }: { entry?: FoodEntry; query: URLSearchParams; back: string }) {
  const editing = !!entry;
  const [when, setWhen] = useState<When>(() => (entry ? whenFromEntry(entry) : initialWhen('food', query)));
  const [changingWhen, setChangingWhen] = useState(false);
  const [meal, setMeal] = useState<Meal | undefined>(() => entry?.meal ?? mealForTime(when.time));
  // Until he picks a meal himself, the guess follows the time.
  const [mealPicked, setMealPicked] = useState(editing);
  const [text, setText] = useState(entry?.text ?? '');
  const [tags, setTags] = useState<FoodTag[]>(entry?.tags ?? []);
  const [errors, setErrors] = useState<FieldErrors>({});

  const save = async () => {
    const saved = await saveEntry('food', entry?.id, {
      date: when.date,
      time: when.time,
      timeLabel: entry && entry.date === when.date && entry.time === when.time ? entry.timeLabel : undefined,
      meal: meal!,
      text,
      tags,
    }, setErrors);
    if (saved) goBack(back);
  };

  return (
    <Screen>
      <EntryHeader
        editing={editing}
        title={editing ? editTitle(entry!.meal) : 'Log food'}
        when={when}
        timeLabel={entry && entry.date === when.date && entry.time === when.time ? entry.timeLabel : undefined}
        back={back}
        onChangeWhen={() => setChangingWhen(true)}
      />

      <Card>
        <ChoiceGroup
          question="Which meal?"
          options={MEALS.map((m) => ({ value: m, label: MEAL_LABELS[m] }))}
          value={meal}
          onChange={(m) => { setMeal(m); setMealPicked(true); }}
          error={errors.meal}
        />
        <TextField label="What did you have?" value={text} onInput={setText} multiline large error={errors.text} />
      </Card>

      <Card tight>
        <MultiChoiceGroup
          question={<>Did it have any of these? <span class="optional">(optional)</span></>}
          options={FOOD_TAGS.map((t) => ({ value: t, label: FOOD_TAG_LABELS[t] }))}
          values={tags}
          onChange={setTags}
          columns="wrap"
          gapSm
          choiceClass="choice--pill"
        />
      </Card>

      <SaveButton onClick={save}>{editing ? 'Save changes' : 'Save'}</SaveButton>

      {editing && <DeleteEntry kind="food" id={entry!.id} back={back} />}

      <EntryMiniLog kind="food" date={when.date} excludeId={entry?.id} editing={editing} back={back} />

      <WhenDialog
        open={changingWhen}
        when={when}
        onCancel={() => setChangingWhen(false)}
        onDone={(w) => {
          setWhen(w);
          setChangingWhen(false);
          if (!mealPicked) setMeal(mealForTime(w.time));
        }}
      />
    </Screen>
  );
}
