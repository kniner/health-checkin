// Send my data, in a real browser. Clock fixed to Fri 11/27/2026, 2:40 PM.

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

const someEntries = [
  `await repo.addEntry('bp', { date: '2026-11-20', time: '08:00', session: 'AM', status: 'taken', systolic: 128, diastolic: 80, pulse: 70, afib: false, ir: false, readings: 2 });`,
  `await repo.addEntry('stool', { date: '2026-11-21', time: '09:00', bristol: 4, color: 'brown', blood: 'none' });`,
  `await repo.addEntry('food', { date: '2026-11-22', time: '12:00', meal: 'lunch', text: 'Soup', tags: [] });`,
  `await repo.addEntry('symptoms', { date: '2026-11-22', time: '20:00', items: [], feltFine: true });`,
].join('\n');

const NAME = 'Health check-in 10-29-2026 to 11-27-2026';

test('starts with everything picked, like the mockup', async ({ page }) => {
  await open(page);
  await page.getByRole('link', { name: 'Send data' }).click();
  await expect(page.getByRole('heading', { name: 'Send my data' })).toBeVisible();
  await expect(page.getByText("Everything is already picked. Uncheck anything you don't want to send.")).toBeVisible();

  await expect(page.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('10/29/2026 to 11/27/2026')).toBeVisible();
  for (const name of ['Blood pressure and pulse', 'Bowel movements', 'Food', 'Symptoms', 'Water', /PDF report/, /Excel spreadsheet/, /CSV file/, 'Remember this address for next time']) {
    await expect(page.getByRole('checkbox', { name })).toBeChecked();
  }
  await expect(page.getByLabel('Email address')).toHaveAttribute('placeholder', 'name@example.com');
  await expect(page.getByText('Opens your email with the files attached. Then tap Send.')).toBeVisible();
  await expect(page.getByText(/doctor/i)).toHaveCount(0);

  await page.getByRole('button', { name: 'Last 3 months' }).click();
  await expect(page.getByText('08/28/2026 to 11/27/2026')).toBeVisible();
});

test('explains what to fix before making files', async ({ page }) => {
  await open(page);
  await page.goto('/#/send');
  for (const name of ['Blood pressure and pulse', 'Bowel movements', 'Food', 'Symptoms', 'Water']) {
    await page.getByRole('checkbox', { name }).uncheck();
  }
  await page.getByRole('checkbox', { name: /PDF report/ }).uncheck();
  await page.getByRole('checkbox', { name: /Excel spreadsheet/ }).uncheck();
  await page.getByRole('checkbox', { name: /CSV file/ }).uncheck();
  await page.getByLabel('Email address').fill('not an email');
  await page.getByRole('button', { name: 'Pick dates' }).click();
  await page.getByLabel('First day').fill('2026-11-25');
  await page.getByLabel('Last day').fill('2026-11-20');
  await page.getByRole('button', { name: 'Email it' }).click();

  await expect(page.getByText('The first day needs to be before the last day.')).toBeVisible();
  await expect(page.getByText('Check at least one thing to include.')).toBeVisible();
  await expect(page.getByText('Check at least one kind of file.')).toBeVisible();
  await expect(page.getByText("That email address doesn't look right.")).toBeVisible();

  // Nothing logged in the days picked.
  await page.getByRole('checkbox', { name: 'Food' }).check();
  await page.getByRole('checkbox', { name: /CSV file/ }).check();
  await page.getByLabel('Email address').fill('');
  await page.getByLabel('First day').fill('2026-11-01');
  await page.getByRole('button', { name: 'Download instead' }).click();
  await expect(page.getByText('Nothing was logged in these days. Try more days.')).toBeVisible();
});

test('Download instead saves all three files and remembers the address', async ({ page }) => {
  await open(page);
  await seed(page, someEntries);
  await page.goto('/#/send');
  await page.getByLabel('Email address').fill('me@example.com');

  const names: string[] = [];
  page.on('download', (d) => names.push(d.suggestedFilename()));
  await page.getByRole('button', { name: 'Download instead' }).click();
  await expect(page.getByText('Files saved to your phone')).toBeVisible();
  await expect.poll(() => names.sort()).toEqual([`${NAME}.csv`, `${NAME}.pdf`, `${NAME}.xlsx`]);

  await page.reload();
  await expect(page.getByLabel('Email address')).toHaveValue('me@example.com');

  // Unchecking "Remember" forgets it.
  await page.getByRole('checkbox', { name: 'Remember this address for next time' }).uncheck();
  await page.getByRole('checkbox', { name: /PDF report/ }).uncheck();
  await page.getByRole('checkbox', { name: /Excel spreadsheet/ }).uncheck();
  await page.getByRole('button', { name: 'Download instead' }).click();
  await expect(page.getByText('File saved to your phone')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /CSV file/ })).toBeChecked();
  await expect(page.getByLabel('Email address')).toHaveValue('');
});

test('Email it opens the share sheet with the files and copies the address', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { shared?: unknown; copied?: string };
    Object.defineProperty(navigator, 'canShare', { value: (d: { files?: File[] }) => !!d.files?.length, configurable: true });
    Object.defineProperty(navigator, 'share', {
      value: async (d: { files: File[]; title: string }) => { w.shared = { names: d.files.map((f) => f.name), types: d.files.map((f) => f.type), title: d.title }; },
      configurable: true,
    });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => { w.copied = t; } }, configurable: true });
  });
  await open(page);
  await seed(page, someEntries);
  await page.goto('/#/send');
  await page.getByLabel('Email address').fill('dr.lee@example.com');
  await page.getByRole('checkbox', { name: /Excel spreadsheet/ }).uncheck();
  await page.getByRole('button', { name: 'Email it' }).click();

  const dialog = page.getByRole('dialog', { name: 'Your files are ready' });
  await expect(dialog).toContainText("It's dr.lee@example.com.");
  await dialog.getByRole('button', { name: 'Open my email' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Files are ready to send')).toBeVisible();

  const result = await page.evaluate(() => {
    const w = window as unknown as { shared: unknown; copied: string };
    return { shared: w.shared, copied: w.copied };
  });
  expect(result.copied).toBe('dr.lee@example.com');
  expect(result.shared).toEqual({
    names: [`${NAME}.pdf`, `${NAME}.csv`],
    types: ['application/pdf', 'text/csv'],
    title: "Health check-in, 10/29/2026 to 11/27/2026",
  });
});

test('Email it falls back to saving the files when the phone can\'t share them', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true });
  });
  await open(page);
  await seed(page, someEntries);
  await page.goto('/#/send');
  await page.getByLabel('Email address').fill('me@example.com');

  const names: string[] = [];
  page.on('download', (d) => names.push(d.suggestedFilename()));
  await page.getByRole('button', { name: 'Email it' }).click();
  const dialog = page.getByRole('dialog', { name: 'Your files are saved' });
  await expect(dialog).toContainText('Start a new email to me@example.com and attach them.');
  await expect.poll(() => names.length).toBe(3);
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(dialog).toBeHidden();
});
