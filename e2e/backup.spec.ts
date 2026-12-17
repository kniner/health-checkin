// Backup, in a real browser. Clock fixed to Fri 11/27/2026, 2:40 PM.

import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-27T14:40:00'));
});

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
}

async function seed(page: Page, body: string) {
  await page.evaluate(async (b) => {
    const path = '/src/db/repo.ts';
    const repo = await import(/* @vite-ignore */ path);
    await new Function('repo', `return (async () => { ${b} })()`)(repo);
  }, body);
}

const food = (date: string, text: string) =>
  `await repo.addEntry('food', { date: '${date}', time: '12:00', meal: 'lunch', text: '${text}', tags: [] });`;

/** Node's Buffer, which setInputFiles wants (the project doesn't load Node's types). */
const fileBytes = (text: string) =>
  (globalThis as unknown as { Buffer: { from(s: string): never } }).Buffer.from(text);

function stubShare(page: Page, canShare = true) {
  return page.addInitScript((can) => {
    const w = window as unknown as { shared?: { names: string[]; text: string } };
    Object.defineProperty(navigator, 'canShare', { value: () => can, configurable: true });
    Object.defineProperty(navigator, 'share', {
      value: async (d: { files: File[] }) => { w.shared = { names: d.files.map((f) => f.name), text: await d.files[0].text() }; },
      configurable: true,
    });
  }, canShare);
}

test('Home reminds him, and saving a backup clears the reminder', async ({ page }) => {
  await stubShare(page);
  await open(page);
  await expect(page.getByText('Time to save a backup')).toHaveCount(0);

  await seed(page, food('2026-11-20', 'Soup'));
  await page.reload();
  const banner = page.getByRole('status').filter({ hasText: 'Time to save a backup' });
  await expect(banner).toContainText("You haven't saved one yet.");
  await banner.getByRole('link', { name: 'Back up now' }).click();

  await expect(page.getByRole('heading', { name: 'Backup', exact: true })).toBeVisible();
  await expect(page.getByText("You haven't saved a backup yet.")).toBeVisible();
  await page.getByRole('button', { name: 'Save a backup' }).click();
  await expect(page.getByText('Backup saved', { exact: true })).toBeVisible();
  await expect(page.getByText('Your last backup was Fri 11/27 (today).')).toBeVisible();

  const shared = await page.evaluate(() => (window as unknown as { shared: { names: string[]; text: string } }).shared);
  expect(shared.names).toEqual(['Health check-in backup 11-27-2026.json']);
  expect(JSON.parse(shared.text).food[0].text).toBe('Soup');

  await page.getByRole('link', { name: 'Home' }).click();
  await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
  await expect(page.getByText('Time to save a backup')).toHaveCount(0);
});

test('saves to Downloads when the phone cannot share the file', async ({ page }) => {
  await stubShare(page, false);
  await open(page);
  await seed(page, food('2026-11-27', 'Soup'));
  await page.goto('/#/send');
  await page.getByRole('link', { name: 'Save a backup of everything' }).click();
  await expect(page.getByRole('link', { name: 'Send my data' })).toBeVisible();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save a backup' }).click();
  expect((await download).suggestedFilename()).toBe('Health check-in backup 11-27-2026.json');
  await expect(page.getByText('Backup saved to your Downloads')).toBeVisible();
});

test('loads a backup onto a phone without deleting anything', async ({ page }) => {
  await open(page);
  await seed(page, food('2026-11-27', 'Already here'));
  await page.goto('/#/backup');

  const base = { createdAt: '2026-11-20T12:00:00.000Z', updatedAt: '2026-11-20T12:00:00.000Z' };
  const backup = {
    app: 'health-checkin',
    version: 1,
    savedAt: '2026-11-22T12:00:00.000Z',
    bp: [{ ...base, id: 'b1', date: '2026-11-20', time: '08:00', session: 'AM', status: 'taken', systolic: 128, diastolic: 80, pulse: 70 }],
    stool: [],
    food: [{ ...base, id: 'f1', date: '2026-11-21', time: '12:00', meal: 'lunch', text: 'From the backup', tags: [] }],
    symptoms: [],
    water: [{ date: '2026-11-21', glasses: 4 }],
    dayReview: [],
    settings: {},
  };
  const input = page.locator('input[type=file]');

  // A file that isn't a backup.
  await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: fileBytes('hello') });
  await expect(page.getByText("That file isn't a backup from this app.")).toBeVisible();

  await input.setInputFiles({ name: 'Health check-in backup 11-22-2026.json', mimeType: 'application/json', buffer: fileBytes(JSON.stringify(backup)) });
  const dialog = page.getByRole('dialog', { name: 'Load this backup?' });
  await expect(dialog).toContainText('It has 2 entries from 11/20/2026 to 11/21/2026. Nothing on this phone will be deleted.');
  await dialog.getByRole('button', { name: 'Load it' }).click();
  await expect(page.getByText('Added 2 entries')).toBeVisible();

  await page.goto('/#/day/2026-11-21');
  await expect(page.getByText('From the backup')).toBeVisible();
  await page.goto('/#/day/2026-11-27');
  await expect(page.getByText('Already here')).toBeVisible();

  // Loading it again adds nothing.
  await page.goto('/#/backup');
  await page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: fileBytes(JSON.stringify(backup)) });
  await page.getByRole('dialog', { name: 'Load this backup?' }).getByRole('button', { name: 'Load it' }).click();
  await expect(page.getByText('Everything was already on this phone')).toBeVisible();
});

test('after an update, the first thing he saves is followed by "Save a backup?"', async ({ page }) => {
  await stubShare(page);
  await open(page);
  // Pretend an older version of the app ran last, and he already has a log.
  await seed(page, `${food('2026-11-27', 'Soup')} await repo.updateSettings({ appBuild: 'older-version', lastBackupAt: new Date().toISOString() });`);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('link', { name: /Log food/ }).click();
  await page.getByLabel('What did you have?').fill('Toast');
  await page.getByRole('button', { name: 'Save' }).click();

  const dialog = page.getByRole('dialog', { name: 'The app was updated' });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Save a backup' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Backup saved', { exact: true })).toBeVisible();
  const shared = await page.evaluate(() => (window as unknown as { shared: { text: string } }).shared);
  expect(JSON.parse(shared.text).food.map((f: { text: string }) => f.text).sort()).toEqual(['Soup', 'Toast']);

  // Only once.
  await page.getByRole('link', { name: /Log food/ }).click();
  await page.getByLabel('What did you have?').fill('Tea');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'The app was updated' })).toBeHidden();
});
