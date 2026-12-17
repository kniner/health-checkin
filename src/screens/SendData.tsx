// Send my data (mockups/SendToDoctor.html). Everything starts picked. "Email it"
// opens the phone's share sheet with the files attached; "Download instead"
// saves them. The address can be his own, so the screen never says "doctor".

import { useEffect, useState } from 'preact/hooks';
import { BackLink, Card, ChoiceGroup, FieldError, Modal, Screen, ScreenTitle, showToast } from '../components/ui';
import { Download, Envelope } from '../components/icons';
import { useNow } from '../hooks';
import { getSettings, updateSettings } from '../db/repo';
import { validateEmail } from '../db/validate';
import { addDays, fullDate, isISODate, toISODate, parseISODate, type ISODate } from '../lib/dates';
import type { FileType } from '../export/share';
import type { IncludeKind } from '../export/data';

export type RangeChoice = '30' | '90' | 'pick';

/** "Last 30 days" includes today. "Last 3 months" goes back three calendar months. */
export function rangeFor(choice: Exclude<RangeChoice, 'pick'>, today: ISODate): [ISODate, ISODate] {
  if (choice === '30') return [addDays(today, -29), today];
  const t = parseISODate(today);
  const y = t.getFullYear();
  const m = t.getMonth() - 3;
  // Same day of the month three months back, held to that month's last day (5/31 goes to 2/28).
  const lastDay = new Date(y, m + 1, 0).getDate();
  const back = new Date(y, m, Math.min(t.getDate(), lastDay));
  return [addDays(toISODate(back), 1), today];
}

const KINDS: { value: IncludeKind; label: string }[] = [
  { value: 'bp', label: 'Blood pressure and pulse' },
  { value: 'stool', label: 'Bowel movements' },
  { value: 'food', label: 'Food' },
  { value: 'symptoms', label: 'Symptoms' },
  { value: 'water', label: 'Water' },
];

const FILES: { value: FileType; label: string; hint: string }[] = [
  { value: 'pdf', label: 'PDF report', hint: 'Short summary with charts, easy to print' },
  { value: 'xlsx', label: 'Excel spreadsheet', hint: 'Every entry, one tab for each kind' },
  { value: 'csv', label: 'CSV file', hint: 'Plain list of every entry' },
];

type Errors = Partial<Record<'dates' | 'kinds' | 'files' | 'email' | 'send', string>>;
type Busy = null | 'email' | 'download';
type Dialog = null | { kind: 'share'; files: File[] } | { kind: 'saved'; count: number };

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export function SendData() {
  const { today } = useNow();
  const [range, setRange] = useState<RangeChoice>('30');
  const [from, setFrom] = useState(() => addDays(today, -6));
  const [to, setTo] = useState(today);
  const [kinds, setKinds] = useState<IncludeKind[]>(KINDS.map((k) => k.value));
  const [types, setTypes] = useState<FileType[]>(FILES.map((f) => f.value));
  const [email, setEmail] = useState('');
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState<Busy>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  // Fill in the address he asked us to remember.
  useEffect(() => {
    let live = true;
    getSettings().then((s) => {
      if (live && s.rememberedEmail) setEmail((cur) => cur || s.rememberedEmail!);
    });
    return () => { live = false; };
  }, []);

  const [start, end] = range === 'pick' ? [from, to] : rangeFor(range, today);

  function check(): Errors {
    const e: Errors = {};
    if (range === 'pick') {
      if (!isISODate(from) || !isISODate(to)) e.dates = 'Pick a first day and a last day.';
      else if (to > today) e.dates = "The last day can't be after today.";
      else if (from > to) e.dates = 'The first day needs to be before the last day.';
    }
    if (!kinds.length) e.kinds = 'Check at least one thing to include.';
    if (!types.length) e.files = 'Check at least one kind of file.';
    if (email.trim() && !validateEmail(email)) e.email = "That email address doesn't look right.";
    return e;
  }

  async function run(mode: Exclude<Busy, null>) {
    const e = check();
    setErrors(e);
    if (Object.keys(e).length) {
      requestAnimationFrame(() => document.querySelector('.field-error')?.scrollIntoView({ block: 'center' }));
      return;
    }
    setBusy(mode);
    try {
      const addr = email.trim();
      await updateSettings({ rememberedEmail: remember && addr ? addr : undefined });
      const share = await import('../export/share');
      let files: File[];
      try {
        files = await share.buildFiles({ start, end, kinds, types, today });
      } catch (err) {
        if (err instanceof share.NothingToSend) {
          setErrors({ send: 'Nothing was logged in these days. Try more days.' });
          return;
        }
        throw err;
      }
      if (mode === 'email' && share.canShareFiles(files)) {
        // Sharing has to start from a tap, and building the files took that tap's
        // turn, so a box asks for one more tap to open his email.
        setDialog({ kind: 'share', files });
      } else {
        share.downloadFiles(files);
        if (mode === 'email') setDialog({ kind: 'saved', count: files.length });
        else showToast(files.length === 1 ? 'File saved to your phone' : 'Files saved to your phone');
      }
    } catch (err) {
      console.error(err);
      setErrors({ send: 'Something went wrong making the files. Please try again.' });
    } finally {
      setBusy(null);
    }
  }

  async function openEmail(files: File[]) {
    const share = await import('../export/share');
    const addr = email.trim();
    // Both calls start in this same tap: the copy, then the share sheet.
    if (addr) void share.copyText(addr);
    try {
      const sent = await share.shareFiles(files, `Health check-in, ${fullDate(start)} to ${fullDate(end)}`);
      setDialog(null);
      if (sent) showToast('Files are ready to send');
    } catch (err) {
      console.error(err);
      // The share sheet failed: save the files instead so nothing is lost.
      share.downloadFiles(files);
      setDialog({ kind: 'saved', count: files.length });
    }
  }

  const addr = email.trim();

  return (
    <Screen>
      <BackLink to="#/" label="Home" />
      <ScreenTitle title="Send my data" sub="Everything is already picked. Uncheck anything you don't want to send." />

      <Card tight>
        <ChoiceGroup<RangeChoice>
          question="Which days?"
          questionClass="question question--lg"
          columns={3}
          gapSm
          choiceClass="choice--range"
          value={range}
          onChange={(v) => { setRange(v); setErrors((e) => ({ ...e, dates: undefined, send: undefined })); }}
          options={[
            { value: '30', label: 'Last 30 days' },
            { value: '90', label: 'Last 3 months' },
            { value: 'pick', label: 'Pick dates' },
          ]}
        />
        {range === 'pick' ? (
          <div class="date-range">
            <label class="date-range__field">
              First day
              <input
                type="date"
                value={from}
                max={today}
                aria-invalid={errors.dates ? 'true' : undefined}
                onInput={(e) => setFrom(e.currentTarget.value)}
              />
            </label>
            <label class="date-range__field">
              Last day
              <input
                type="date"
                value={to}
                max={today}
                aria-invalid={errors.dates ? 'true' : undefined}
                onInput={(e) => setTo(e.currentTarget.value)}
              />
            </label>
          </div>
        ) : (
          <div class="range-note">{fullDate(start)} to {fullDate(end)}</div>
        )}
        {errors.dates && <FieldError>{errors.dates}</FieldError>}
      </Card>

      <Card class="checks">
        <fieldset>
          <legend class="checks__title">What to include</legend>
          {KINDS.map((k) => (
            <label class="check-row" key={k.value}>
              <input
                type="checkbox"
                checked={kinds.includes(k.value)}
                onChange={() => { setKinds(toggle(kinds, k.value)); setErrors((e) => ({ ...e, kinds: undefined })); }}
              />
              {k.label}
            </label>
          ))}
        </fieldset>
        {errors.kinds && <FieldError>{errors.kinds}</FieldError>}
      </Card>

      <Card class="checks">
        <fieldset>
          <legend class="checks__title">Files to send</legend>
          {FILES.map((f) => (
            <label class="check-row check-row--file" key={f.value}>
              <input
                type="checkbox"
                checked={types.includes(f.value)}
                onChange={() => { setTypes(toggle(types, f.value)); setErrors((e) => ({ ...e, files: undefined })); }}
              />
              <span class="check-row__text">
                <span class="check-row__label">{f.label}</span>
                <span class="check-row__hint">{f.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {errors.files && <FieldError>{errors.files}</FieldError>}
      </Card>

      <Card tight class="email-card">
        <div class="text-field email-field">
          <label for="send-email">Email address</label>
          <input
            id="send-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="name@example.com"
            value={email}
            aria-invalid={errors.email ? 'true' : undefined}
            aria-describedby={errors.email ? 'send-email-error' : undefined}
            onInput={(e) => { setEmail(e.currentTarget.value); setErrors((x) => ({ ...x, email: undefined })); }}
          />
          {errors.email && <FieldError id="send-email-error">{errors.email}</FieldError>}
        </div>
        <label class="check-row check-row--plain">
          <input type="checkbox" checked={remember} onChange={() => setRemember(!remember)} />
          Remember this address for next time
        </label>
      </Card>

      {errors.send && <FieldError>{errors.send}</FieldError>}

      <div class="send-actions">
        <button type="button" class="btn btn--primary btn--save" disabled={busy !== null} onClick={() => run('email')}>
          <Envelope size={26} color="currentColor" />
          {busy === 'email' ? 'Getting files ready…' : 'Email it'}
        </button>
        <div class="send-note">Opens your email with the files attached. Then tap Send.</div>
      </div>

      <button type="button" class="btn btn--outline-dark btn--download" disabled={busy !== null} onClick={() => run('download')}>
        <Download size={22} color="currentColor" />
        {busy === 'download' ? 'Getting files ready…' : 'Download instead'}
      </button>

      <a class="btn btn--secondary backup-link" href="#/backup?back=/send">Save a backup of everything</a>

      <Modal open={dialog?.kind === 'share'} title="Your files are ready" onClose={() => setDialog(null)}>
        {addr ? (
          <p class="dialog__text">
            Your email will open with the files attached. The address is copied: in the <b>To:</b> line,
            press and hold, then tap <b>Paste</b>. It's {addr}.
          </p>
        ) : (
          <p class="dialog__text">Your email will open with the files attached. Type who it's for, then tap Send.</p>
        )}
        <button
          type="button"
          class="btn btn--primary btn--confirm"
          autofocus
          onClick={() => dialog?.kind === 'share' && openEmail(dialog.files)}
        >
          <Envelope size={24} color="currentColor" />
          Open my email
        </button>
        <button type="button" class="btn btn--outline-dark" onClick={() => setDialog(null)}>Not now</button>
      </Modal>

      <Modal open={dialog?.kind === 'saved'} title={dialog?.kind === 'saved' && dialog.count === 1 ? 'Your file is saved' : 'Your files are saved'} onClose={() => setDialog(null)}>
        <p class="dialog__text">
          This phone can't attach files to an email from here, so they were saved to your Downloads instead.
          {addr ? <> Start a new email to <b>{addr}</b> and attach them.</> : ' Start a new email and attach them.'}
        </p>
        <button type="button" class="btn btn--primary btn--confirm" autofocus onClick={() => setDialog(null)}>OK</button>
      </Modal>
    </Screen>
  );
}
