// Backup: save a copy of everything, and load one back. There is no mockup for
// this screen, so it reuses the parts and wording style of Send my data.
//
// Phones only open the share sheet straight from a tap, so the backup file is
// made as soon as the screen opens and "Save a backup" can share it at once.

import { useEffect, useRef, useState } from 'preact/hooks';
import { BackLink, Card, ConfirmDialog, FieldError, Modal, Screen, ScreenTitle, showToast } from '../components/ui';
import { Download } from '../components/icons';
import { useNow } from '../hooks';
import { getSettings, onDataChange } from '../db/repo';
import {
  backupCount, backupFile, daysAgo, markBackedUp, NotABackup, readBackup, restoreBackup, takeBackupPrompt,
  type ReadBackup,
} from '../db/backup';
import { canShareFiles, downloadFiles, shareFiles } from '../export/share';
import { fullDate, shortDate, toISODate } from '../lib/dates';

const BACK_LABELS: Record<string, string> = { '/send': 'Send my data' };

/**
 * Makes the backup file ahead of time (and again when anything changes), so a tap
 * can share it at once. save() resolves true once he has saved it somewhere.
 */
export function useBackupSaver(active: boolean): { ready: boolean; save: () => Promise<boolean> } {
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const refresh = () => backupFile().then(({ file }) => live && setFile(file));
    refresh();
    const off = onDataChange(refresh);
    return () => { live = false; off(); };
  }, [active]);

  async function save(): Promise<boolean> {
    if (!file) return false;
    if (canShareFiles([file])) {
      try {
        if (!(await shareFiles([file], "Health check-in backup"))) return false; // closed without choosing
      } catch (err) {
        console.error(err);
        downloadFiles([file]);
      }
      await markBackedUp();
      showToast('Backup saved');
    } else {
      downloadFiles([file]);
      await markBackedUp();
      showToast('Backup saved to your Downloads');
    }
    return true;
  }
  return { ready: file !== null, save };
}

/**
 * The one-time "Save a backup?" box after an update. Lives at the top of the
 * app and checks each time the screen changes, so it shows on the screen he
 * goes to after saving his first entry.
 */
export function BackupAfterUpdate({ screen }: { screen: string }) {
  const [open, setOpen] = useState(false);
  const { ready, save } = useBackupSaver(open);
  useEffect(() => {
    if (takeBackupPrompt()) setOpen(true);
  }, [screen]);
  return (
    <Modal open={open} title="The app was updated" onClose={() => setOpen(false)}>
      <p>Save a backup now, so everything you've logged is safe. It only takes a moment.</p>
      <button
        type="button"
        class="btn btn--primary btn--confirm"
        disabled={!ready}
        autofocus
        onClick={async () => { if (await save()) setOpen(false); }}
      >
        <Download size={24} color="currentColor" />
        Save a backup
      </button>
      <button type="button" class="btn btn--outline-dark" onClick={() => setOpen(false)}>Not now</button>
    </Modal>
  );
}

export function Backup({ back }: { back: string }) {
  const { today } = useNow();
  const { ready, save } = useBackupSaver(true);
  const [lastBackupAt, setLastBackupAt] = useState<string | undefined | null>(null);
  const [loaded, setLoaded] = useState<ReadBackup | null>(null);
  const [loadError, setLoadError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    const refresh = () => getSettings().then((s) => live && setLastBackupAt(s.lastBackupAt));
    refresh();
    const off = onDataChange(refresh);
    return () => { live = false; off(); };
  }, []);

  async function pick(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const chosen = el.files?.[0];
    el.value = ''; // so picking the same file again still works
    if (!chosen) return;
    setLoadError(undefined);
    try {
      setLoaded(readBackup(await chosen.text()));
    } catch (err) {
      setLoadError(err instanceof NotABackup && err.message
        ? err.message
        : "That file isn't a backup from this app. Look for one named \"Health check-in backup\".");
    }
  }

  async function load() {
    if (!loaded) return;
    setBusy(true);
    try {
      const { added, updated } = await restoreBackup(loaded.backup);
      setLoaded(null);
      const n = added + updated;
      showToast(n === 0 ? 'Everything was already on this phone' : n === 1 ? 'Added 1 entry' : `Added ${n} entries`, 4000);
    } catch (err) {
      console.error(err);
      setLoaded(null);
      setLoadError('Something went wrong loading the backup. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const n = loaded ? backupCount(loaded.backup) : 0;

  return (
    <Screen>
      <BackLink to={`#${back}`} label={BACK_LABELS[back] ?? 'Home'} />
      <ScreenTitle
        title="Backup"
        sub="A backup is a copy of everything you've logged. Keep it somewhere other than this phone, so nothing is lost if the phone is."
      />

      <Card tight>
        <h2 class="card-title">Save a backup</h2>
        <p class="card-text" aria-live="polite">
          {lastBackupAt === null
            ? '\u00A0'
            : lastBackupAt
              ? <>Your last backup was <b>{shortDate(toISODate(new Date(lastBackupAt)))}</b> ({daysAgo(lastBackupAt, today)}).</>
              : <>You haven't saved a backup yet.</>}
        </p>
        <button type="button" class="btn btn--primary btn--save" disabled={!ready} onClick={save}>
          <Download size={26} color="currentColor" />
          Save a backup
        </button>
        <p class="card-text card-text--sm">
          Your phone will ask where to put it. Email it to yourself, or save it to your files or cloud storage.
        </p>
      </Card>

      <Card tight>
        <h2 class="card-title">Load a backup</h2>
        <p class="card-text">
          Use this on a new phone, or if something has gone missing. Nothing on this phone gets deleted.
        </p>
        <button type="button" class="btn btn--outline-dark btn--download" onClick={() => input.current?.click()}>
          Load a backup
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json,text/plain"
          class="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={pick}
        />
        {loadError && <FieldError>{loadError}</FieldError>}
      </Card>

      <ConfirmDialog
        open={loaded !== null}
        title="Load this backup?"
        confirmLabel={busy ? 'Loading…' : 'Load it'}
        cancelLabel="Cancel"
        onConfirm={load}
        onCancel={() => setLoaded(null)}
      >
        {loaded && (
          <>
            <p>
              {n === 1 ? 'It has 1 entry' : `It has ${n} entries`}
              {loaded.first && loaded.last && (loaded.first === loaded.last
                ? ` from ${fullDate(loaded.first)}`
                : ` from ${fullDate(loaded.first)} to ${fullDate(loaded.last)}`)}
              . Nothing on this phone will be deleted.
            </p>
            {loaded.skipped > 0 && (
              <p>{loaded.skipped === 1 ? '1 damaged line' : `${loaded.skipped} damaged lines`} will be left out.</p>
            )}
          </>
        )}
      </ConfirmDialog>
    </Screen>
  );
}
