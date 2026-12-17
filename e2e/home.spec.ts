// Home screen and water, in a real browser. Clock fixed to Fri 11/27/2026, 2:30 PM.

import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-27T14:30:00'));
});

test('greets him with the date and what is due', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
  await expect(page.getByText('Friday, November 27')).toBeVisible();
  await expect(page.getByRole('link', { name: /Blood pressure check-in/ })).toContainText('Evening reading not done yet');
  await expect(page.getByText('Nothing logged yet today.')).toBeVisible();
});

test('the four big buttons open their screens', async ({ page }) => {
  await page.goto('/');
  for (const [button, heading] of [
    ['Blood pressure check-in', 'Blood pressure check-in'],
    ['Log a bowel movement', 'Log a bowel movement'],
    ['Log food', 'Log food'],
    ['How are you feeling?', 'How are you feeling?'],
  ]) {
    await page.getByRole('link', { name: new RegExp(button.replace('?', '\\?')) }).click();
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await page.getByRole('link', { name: 'Home' }).click();
  }
});

test('counts water for today and for an earlier day', async ({ page }) => {
  await page.goto('/');
  const water = page.getByRole('region', { name: 'Water' });
  const minus = water.getByRole('button', { name: 'One less glass of water' });
  const plus = water.getByRole('button', { name: 'One more glass of water' });
  await expect(minus).toBeDisabled();
  await plus.click();
  await plus.click();
  await plus.click();
  await expect(water).toContainText('3 glasses of water today');
  await minus.click();
  await expect(water).toContainText('2 glasses of water today');

  await water.getByRole('link', { name: 'Change day' }).click();
  await expect(page.getByRole('heading', { name: 'Water on another day' })).toBeVisible();
  await expect(page.getByText('Thu 11/26')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next day' })).toBeDisabled();
  await page.getByRole('button', { name: 'One more glass', exact: true }).click();
  await expect(page.locator('.water-earlier__num')).toHaveText('1');
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.getByText('Wed 11/25')).toBeVisible();
  await expect(page.locator('.water-earlier__num')).toHaveText('0');

  await page.getByRole('link', { name: 'Done, back to today' }).click();
  await expect(water).toContainText('2 glasses of water today');
});

test('lists today in time order, and tapping an entry edits it', async ({ page }) => {
  await page.goto('/#/food');
  await page.getByRole('button', { name: 'Change time' }).click();
  await page.getByRole('dialog').getByLabel('Time').fill('12:15');
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await page.getByLabel('What did you have?').fill('Turkey sandwich, chips, coffee');
  await page.getByRole('button', { name: 'Save' }).click();

  await page.getByRole('link', { name: /Log a bowel movement/ }).click();
  await page.getByRole('button', { name: 'Change time' }).click();
  await page.getByRole('dialog').getByLabel('Time').fill('08:10');
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: /Type 5/ }).click();
  await page.getByRole('button', { name: 'Brown' }).click();
  await page.getByRole('button', { name: 'None' }).click();
  await page.getByRole('button', { name: 'Save' }).click();

  await page.getByRole('link', { name: /Blood pressure check-in/ }).click();
  await page.getByLabel('Top number').fill('118');
  await page.getByLabel('Bottom number').fill('76');
  await page.getByLabel('Pulse', { exact: true }).first().fill('70');
  await page.getByRole('button', { name: 'Save reading' }).click();

  const today = page.getByRole('region', { name: 'Today so far' });
  const rows = today.locator('.today__row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toHaveText(/8:10 AM · Bowel movement\s*Type 5/);
  await expect(rows.nth(1)).toHaveText(/12:15 PM · Lunch\s*Turkey sandwich/);
  await expect(rows.nth(2)).toHaveText(/2:30 PM · Blood pressure\s*118\/76 · 70/);
  await expect(page.getByRole('link', { name: /Blood pressure check-in/ })).toContainText('Evening reading done');

  await rows.nth(1).click();
  await expect(page.getByRole('heading', { name: 'Edit lunch' })).toBeVisible();
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
});

test('Review my day and Send data lead somewhere', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Review my day' }).click();
  await expect(page.getByRole('heading', { name: 'My day' })).toBeVisible();
  await page.getByRole('link', { name: 'Home' }).click();
  await page.getByRole('link', { name: 'Send data' }).click();
  await expect(page.getByRole('heading', { name: 'Send my data' })).toBeVisible();
});

test('asks for his name once, then greets him by it', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: "What's your name?" })).toBeVisible();
  await page.getByRole('button', { name: 'Save my name' }).click();
  await expect(page.getByText('Type your name first.')).toBeVisible();
  await page.getByLabel('Your first name').fill('  Pat ');
  await page.getByRole('button', { name: 'Save my name' }).click();
  await expect(page.getByRole('heading', { name: 'Hi Pat' })).toBeVisible();
  await expect(page.getByRole('heading', { name: "What's your name?" })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hi Pat' })).toBeVisible();
  await page.getByRole('link', { name: 'Change my name' }).click();
  await expect(page.getByLabel('Your first name')).toHaveValue('Pat');
  await page.getByLabel('Your first name').fill('Patrick');
  await page.getByRole('button', { name: 'Save my name' }).click();
  await expect(page.getByRole('heading', { name: 'Hi Patrick' })).toBeVisible();
});
