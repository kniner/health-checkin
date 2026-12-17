// "What's your name?": asked on Home the first time, and from "Change my name".
// The name only shows in the greeting and on the PDF; it stays on this phone.

import { useState } from 'preact/hooks';
import { BackLink, Card, PrimaryButton, Screen, ScreenTitle, TextField, showToast } from '../components/ui';
import { updateSettings } from '../db/repo';
import { NAME_MAX } from '../db/types';
import { navigate } from '../router';
import { useName } from '../hooks';

/** The name box and Save button. onSaved runs after the name is stored. */
export function NameForm({ initial = '', onSaved }: { initial?: string; onSaved?: () => void }) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string>();
  const save = async () => {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (!clean) { setError('Type your name first.'); return; }
    if (clean.length > NAME_MAX) { setError(`Use ${NAME_MAX} letters or fewer.`); return; }
    await updateSettings({ name: clean });
    onSaved?.();
  };
  return (
    <form class="name-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <TextField label="Your first name" value={name} onInput={(v) => { setName(v); setError(undefined); }} autoComplete="given-name" error={error} />
      <PrimaryButton type="submit">Save my name</PrimaryButton>
    </form>
  );
}

/** Shown on Home until a name is saved. */
export function NameCard() {
  return (
    <Card>
      <h2 class="name-card__title">What's your name?</h2>
      <p class="name-card__body">So the app can say hello. It stays on this phone.</p>
      <NameForm />
    </Card>
  );
}

export function NameScreen() {
  const current = useName();
  return (
    <Screen>
      <BackLink to="#/" label="Home" />
      <ScreenTitle title="Change my name" />
      <Card>
        {current !== undefined && <NameForm initial={current ?? ''} onSaved={() => { showToast('Name saved'); navigate('/'); }} />}
      </Card>
    </Screen>
  );
}
