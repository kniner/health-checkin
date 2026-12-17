// My day and Pick a day, in a real browser. Clock fixed to Fri 11/27/2026, 2:40 PM.

import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-27T14:40:00'));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
});

/** Save entries through the app's own storage code (the same module the app uses). */
async function seed(page: Page, fn: string) {
  await page.evaluate(async (body) => {
    const path = '/src/db/repo.ts';
    const repo = await import(/* @vite-ignore */ path);
    await new Function('repo', `return (async () => { ${body} })()`)(repo);
  }, fn);
}

const bp = (date: string, session: string, time: string, extra = '') =>
  `await repo.addEntry('bp', { date: '${date}', time: '${time}', session: '${session}', status: 'taken', systolic: 95, diastolic: 74, pulse: 80, afib: true, ir: true ${extra} });`;
const stool = (date: string, time: string, bristol: number) =>
  `await repo.addEntry('stool', { date: '${date}', time: '${time}', bristol: ${bristol}, color: 'brown', blood: 'none' });`;
const fine = (date: string) =>
  `await repo.addEntry('symptoms', { date: '${date}', time: '20:00', items: [], feltFine: true });`;

test('shows today like the mockup and fixes the missing evening reading', async ({ page }) => {
  await seed(page, [
    bp('2026-11-27', 'AM', '09:30'),
    stool('2026-11-27', '08:10', 5),
    `await repo.addEntry('food', { date: '2026-11-27', time: '12:15', meal: 'lunch', text: 'Turkey sandwich, chips, coffee', tags: ['caffeine'] });`,
    `await repo.addEntry('symptoms', { date: '2026-11-27', time: '14:40', feltFine: false, items: [{ name: 'palpitations', severity: 'moderate' }, { name: 'cramps', severity: 'mild' }] });`,
    `await repo.setWater('2026-11-27', 5);`,
  ].join('\n'));

  await page.getByRole('link', { name: 'Review my day' }).click();
  await expect(page.getByRole('heading', { name: 'My day' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Friday 11/27. Tap to pick another day' })).toContainText('Today · tap to pick a day');
  await expect(page.getByRole('button', { name: 'Next day' })).toBeDisabled();

  const tiles = page.locator('.tile');
  await expect(tiles).toHaveText([
    '1 of 2blood pressure readings', '1bowel movement', '1meal logged', '2symptoms', '5glasses of water', '0Type 7s',
  ]);
  const logged = page.getByRole('region', { name: 'Everything you logged' });
  await expect(logged.locator('.logged__row')).toHaveText([
    /8:10 AM\s*Bowel movement\s*Type 5 · soft blobs/,
    /9:30 AM\s*Blood pressure\s*95\/74 · pulse 80 · AFib yes · IR yes/,
    /12:15 PM\s*Lunch\s*Turkey sandwich, chips, coffee · caffeine/,
    /2:40 PM\s*Symptoms\s*Heart racing \(moderate\), stomach cramps \(mild\)/,
  ]);

  await expect(page.getByText('Evening blood pressure')).toBeVisible();
  await page.getByRole('link', { name: 'Do it now' }).click();
  await expect(page.getByText('Fri 11/27 · PM')).toBeVisible();
  await expect(page.getByRole('link', { name: 'My day' })).toBeVisible();
  await page.getByLabel('Top number').fill('110');
  await page.getByLabel('Bottom number').fill('70');
  await page.getByLabel('Pulse', { exact: true }).first().fill('72');
  await page.getByRole('button', { name: 'Save reading' }).click();

  await expect(page.getByRole('heading', { name: 'My day' })).toBeVisible();
  await expect(page.getByText('Evening blood pressure')).toHaveCount(0);
  await expect(tiles.first()).toHaveText('2 of 2blood pressure readings');
});

test('flags a past day with no symptom check-in, and "Add now" fixes it', async ({ page }) => {
  await seed(page, [bp('2026-11-26', 'AM', '09:41'), bp('2026-11-26', 'PM', '23:35'), stool('2026-11-26', '08:00', 7)].join('\n'));
  await page.goto('/#/day/2026-11-26');
  await expect(page.getByText('Yesterday · tap to pick a day')).toBeVisible();
  await expect(page.getByText('No symptom check-in this day. "I feel fine" counts too.')).toBeVisible();
  await expect(page.locator('.tile--warn')).toHaveText('–symptom check-in');

  await page.getByRole('link', { name: 'Add now' }).click();
  await expect(page.getByText(/^Thu 11\/26 · /)).toBeVisible();
  await page.getByRole('button', { name: 'I feel fine today' }).click();

  await expect(page.getByRole('heading', { name: 'My day' })).toBeVisible();
  await expect(page.getByText('No symptom check-in this day.')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Everything you logged' }).getByText('Feeling fine')).toBeVisible();
});

test('steps between days and never past today', async ({ page }) => {
  await page.goto('/#/day/2026-12-25');
  await expect(page.getByText('Friday 11/27')).toBeVisible();
  await page.getByRole('link', { name: 'Previous day' }).click();
  await expect(page.getByText('Thursday 11/26')).toBeVisible();
  await page.getByRole('link', { name: 'Previous day' }).click();
  await expect(page.getByText('Wednesday 11/25')).toBeVisible();
  await expect(page.getByText('Tap to pick a day')).toBeVisible();
  await page.getByRole('link', { name: 'Next day' }).click();
  await expect(page.getByText('Thursday 11/26')).toBeVisible();
});

test('adds something missed to the day shown, and edits from the list', async ({ page }) => {
  await seed(page, fine('2026-11-25'));
  await page.goto('/#/day/2026-11-25');
  await page.getByRole('button', { name: 'Add something I missed' }).click();
  await page.getByRole('dialog', { name: 'What did you miss?' }).getByRole('link', { name: 'Food' }).click();
  await expect(page.getByText(/^Wed 11\/25 · 12:00 PM/)).toBeVisible();
  await page.getByLabel('What did you have?').fill('Soup');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByText('Wednesday 11/25')).toBeVisible();
  await page.getByRole('link', { name: /Soup/ }).click();
  await expect(page.getByRole('heading', { name: 'Edit lunch' })).toBeVisible();
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(page.getByText('Wednesday 11/25')).toBeVisible();

  await page.getByRole('button', { name: 'Add something I missed' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Water' }).click();
  await page.getByRole('button', { name: 'One more glass', exact: true }).click();
  await page.getByRole('link', { name: 'Done, back to my day' }).click();
  await expect(page.locator('.tile').nth(4)).toHaveText('1glass of water');
});

test('rates the day and marks it as looking right', async ({ page }) => {
  await page.goto('/#/day');
  await page.getByRole('button', { name: 'Okay' }).click();
  await expect(page.getByRole('button', { name: 'Okay' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Okay' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Day looks right' }).click();
  await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
  await page.goto('/#/day');
  await expect(page.getByText('You already said this day looks right.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Okay' })).toHaveAttribute('aria-pressed', 'true');
});

test('calendar shows missing days, today, and future days', async ({ page }) => {
  // Started 11/20. Complete days except 11/22 (no PM) and 11/24 (no symptoms).
  const lines: string[] = [];
  for (const d of ['20', '21', '22', '23', '24', '25', '26']) {
    const date = `2026-11-${d}`;
    if (d !== '22') lines.push(bp(date, 'PM', '20:00'));
    if (d !== '24') lines.push(fine(date));
  }
  await seed(page, lines.join('\n'));

  await page.goto('/#/day/2026-11-26');
  await page.getByRole('link', { name: 'Thursday 11/26. Tap to pick another day' }).click();
  await expect(page.getByRole('heading', { name: 'Pick a day' })).toBeVisible();
  await expect(page.getByText('November 2026')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next month' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Previous month' })).toBeDisabled(); // nothing logged before November

  await expect(page.getByRole('link', { name: /something missing/ })).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'November 22, something missing' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'November 24, something missing' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'November 19' })).toBeVisible(); // before he started: not orange
  await expect(page.getByRole('link', { name: 'Friday 11/27, today' })).toBeVisible();
  await expect(page.getByRole('link', { name: /November 28/ })).toHaveCount(0);
  await expect(page.getByText('2 days in November have something missing.')).toBeVisible();

  await page.getByRole('link', { name: 'November 22, something missing' }).click();
  await expect(page.getByText('Sunday 11/22')).toBeVisible();
  await expect(page.getByText('Nothing logged for the evening reading.')).toBeVisible();

  await page.getByRole('link', { name: /Tap to pick another day/ }).click();
  await page.getByRole('link', { name: 'Go to today' }).click();
  await expect(page.getByText('Friday 11/27')).toBeVisible();
});

test('See my numbers opens My numbers, and back returns to the same day', async ({ page }) => {
  await seed(page, [
    bp('2026-11-26', 'AM', '08:00'),
    bp('2026-11-26', 'PM', '20:00'),
    stool('2026-11-26', '09:00', 7),
    stool('2026-11-27', '09:00', 5),
  ].join('\n'));
  await page.goto('/#/day/2026-11-26');
  await page.getByRole('link', { name: 'See my numbers' }).click();

  await expect(page.getByRole('heading', { name: 'My numbers' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Last 7 days' })).toHaveAttribute('aria-pressed', 'true');
  const bpCard = page.getByRole('region', { name: 'Blood pressure' });
  await expect(bpCard).toContainText('95/74');
  await expect(bpCard).toContainText('average, 2 readings');
  await expect(page.getByRole('img', { name: 'Blood pressure readings over the last 7 days' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Bowel movements' })).toContainText('1 of 2 days had a watery (Type 7). Today was a 5, the best day this week.');
  await expect(page.getByRole('img', { name: 'Thu 11/26: Type 7' })).toBeVisible();

  const patterns = page.getByRole('region', { name: 'Patterns we noticed' });
  await expect(patterns.getByText('Too early to tell')).toHaveCount(3);
  await expect(patterns).toContainText('These are patterns in your log, not a diagnosis.');

  await page.getByRole('button', { name: 'Last 30 days' }).click();
  await expect(page.getByRole('img', { name: 'Blood pressure readings over the last 30 days' })).toBeVisible();

  await page.getByRole('link', { name: 'My day' }).click();
  await expect(page.getByRole('link', { name: /Thursday 11\/26/ })).toBeVisible();
});
