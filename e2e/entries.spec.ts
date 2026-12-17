// End-to-end tests for the four entry screens, run in a real browser.
// The clock is fixed to Friday 11/27/2026 at 2:30 PM so dates are predictable.

import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-27T14:30:00'));
});

const savedToHome = async (page: Page) => {
  await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
};

test.describe('blood pressure', () => {
  test('saves a reading, shows it, edits it, and deletes it', async ({ page }) => {
    await page.goto('/#/bp');
    await expect(page.getByRole('heading', { name: 'Blood pressure check-in' })).toBeVisible();
    await expect(page.getByText('Fri 11/27 · PM')).toBeVisible();

    await page.getByLabel('Top number').fill('95');
    await page.getByLabel('Bottom number').fill('74');
    await page.getByLabel('Pulse', { exact: true }).first().fill('80');
    await page.getByRole('group', { name: 'Did the screen show AFib?' }).getByRole('button', { name: 'Yes' }).click();
    await page.getByRole('group', { name: /irregular heartbeat/ }).getByRole('button', { name: 'No' }).click();
    await page.getByRole('button', { name: '2', exact: true }).click();
    await expect(page.getByRole('button', { name: '2', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Save reading' }).click();

    await savedToHome(page);
    await expect(page.getByRole('status').getByText('Saved')).toBeVisible();

    await page.goto('/#/bp');
    const log = page.getByRole('region', { name: 'Earlier today' });
    await expect(log.getByText('95/74 · pulse 80')).toBeVisible();
    await log.getByRole('link', { name: /Edit 2:30 PM/ }).click();

    await expect(page.getByText("You're changing an entry you already saved.")).toBeVisible();
    await expect(page.getByLabel('Top number')).toHaveValue('95');
    await expect(page.getByRole('group', { name: 'Did the screen show AFib?' }).getByRole('button', { name: 'Yes' }))
      .toHaveAttribute('aria-pressed', 'true');
    await page.getByLabel('Pulse', { exact: true }).first().fill('82');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await savedToHome(page);

    await page.goto('/#/bp');
    await expect(page.getByText('95/74 · pulse 82')).toBeVisible();
    await page.getByRole('link', { name: /Edit 2:30 PM/ }).click();
    await page.getByRole('button', { name: 'Delete this entry' }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete this entry?' });
    await dialog.getByRole('button', { name: 'Yes, delete it' }).click();
    await savedToHome(page);
    await page.goto('/#/bp');
    await expect(page.getByText('Earlier today')).toHaveCount(0);
  });

  test('explains what is missing in plain words', async ({ page }) => {
    await page.goto('/#/bp');
    await page.getByRole('button', { name: 'Save reading' }).click();
    await expect(page.getByText('Enter the top number.')).toBeVisible();
    await expect(page.getByText('Enter the bottom number.')).toBeVisible();
    await expect(page.getByText('Enter the pulse.')).toBeVisible();

    await page.getByLabel('Top number').fill('74');
    await page.getByLabel('Bottom number').fill('95');
    await page.getByLabel('Pulse', { exact: true }).first().fill('80');
    await page.getByRole('button', { name: 'Save reading' }).click();
    await expect(page.getByText('The bottom number should be smaller than the top number.')).toBeVisible();
  });

  test('warns about a weak finger monitor reading', async ({ page }) => {
    await page.goto('/#/bp');
    await page.getByLabel('PI %').fill('0.3');
    await expect(page.getByText('This PI is under 0.4, so this may be a weak reading.')).toBeVisible();
    await page.getByRole('button', { name: /Finger monitor/ }).click();
    await expect(page.getByLabel('PI %')).toHaveCount(0);
  });

  test('saves "Forgot" after asking first', async ({ page }) => {
    await page.goto('/#/bp');
    await page.getByRole('button', { name: 'Forgot' }).click();
    const dialog = page.getByRole('dialog', { name: 'No reading this time?' });
    await expect(dialog).toContainText('for the evening reading on Fri 11/27');
    await dialog.getByRole('button', { name: 'Yes, save it' }).click();
    await savedToHome(page);
    await page.goto('/#/bp');
    await expect(page.getByRole('region', { name: 'Earlier today' }).getByText('Forgot')).toBeVisible();
  });

  test('changes the date and session, and never goes past today', async ({ page }) => {
    await page.goto('/#/bp');
    await page.getByRole('button', { name: 'Change date' }).click();
    const dialog = page.getByRole('dialog', { name: 'Change the date' });
    await expect(dialog.getByRole('button', { name: 'Next day' })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Previous day' }).click();
    await expect(dialog.getByText('Yesterday')).toBeVisible();
    await dialog.getByRole('button', { name: 'Morning (AM)' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByText('Thu 11/26 · AM')).toBeVisible();

    // Typing right after the box closes must not be lost.
    await page.getByLabel('Top number').fill('95');
    await expect(page.getByLabel('Top number')).toHaveValue('95');
  });
});

test.describe('bowel movement', () => {
  test('starts on Brown and no blood, and needs a type', async ({ page }) => {
    await page.goto('/#/stool');
    await expect(page.getByRole('button', { name: 'Brown' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'None', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Pick the type that looks most like it (1 to 7).')).toBeVisible();
    await expect(page.getByText('Pick a color.')).toHaveCount(0);
  });

  test('reminds him to call the doctor for red or blood', async ({ page }) => {
    await page.goto('/#/stool');
    await page.getByRole('button', { name: 'Type 6: Mushy, ragged edges' }).click();
    await page.getByRole('button', { name: 'Red or maroon' }).click();
    await page.getByRole('button', { name: 'Streaks on paper' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    const dialog = page.getByRole('dialog', { name: 'Call your doctor' });
    await expect(dialog).toContainText('You said it was red or maroon and there were streaks of blood on the paper.');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await savedToHome(page);
  });

  test('saves a normal one without a reminder, on an earlier day', async ({ page }) => {
    await page.goto('/#/stool');
    await page.getByRole('button', { name: 'Change time' }).click();
    const dialog = page.getByRole('dialog', { name: 'Change the date and time' });
    await dialog.getByRole('button', { name: 'Previous day' }).click();
    await dialog.getByLabel('Time').fill('08:10');
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByText('Thu 11/26 · 8:10 AM')).toBeVisible();

    await page.getByRole('button', { name: 'Type 5: Soft blobs' }).click();
    await page.getByRole('button', { name: 'Brown' }).click();
    await page.getByRole('button', { name: 'None' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await savedToHome(page);

    await page.goto('/#/stool?date=2026-11-26');
    const log = page.getByRole('region', { name: 'Already logged on Thu 11/26' });
    await expect(log.getByText('Type 5 · soft blobs')).toBeVisible();
  });
});

test.describe('food', () => {
  test('logs a meal with tags, then edits it like FoodEdit', async ({ page }) => {
    await page.goto('/#/food');
    // 2:30 PM starts on Lunch.
    await expect(page.getByRole('button', { name: 'Lunch' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByLabel('What did you have?').fill('Turkey sandwich, chips, coffee');
    await page.getByRole('button', { name: 'Caffeine' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await savedToHome(page);

    await page.goto('/#/food');
    await page.getByRole('link', { name: /Edit 2:30 PM · Lunch/ }).click();
    await expect(page.getByRole('heading', { name: 'Edit lunch' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Caffeine' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Delete will ask "Are you sure?" first.')).toBeVisible();
    await page.getByRole('link', { name: 'Cancel' }).click();
    await savedToHome(page);
  });

  test('needs something written', async ({ page }) => {
    await page.goto('/#/food');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Write what you had.')).toBeVisible();
  });
});

test.describe('symptoms', () => {
  test('opens with nothing checked and asks how bad', async ({ page }) => {
    await page.goto('/#/symptoms');
    const pressed = page.locator('.symptom__toggle[aria-pressed="true"]');
    await expect(pressed).toHaveCount(0);

    await page.getByRole('button', { name: /Heart racing or fluttering/ }).click();
    await page.getByRole('button', { name: /Stomach cramps/ }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Pick how bad it is.')).toHaveCount(2);

    await page.getByRole('group', { name: /How bad\? Heart racing/ }).getByRole('button', { name: 'Moderate' }).click();
    await page.getByRole('group', { name: /How bad\? Stomach cramps/ }).getByRole('button', { name: 'Mild' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await savedToHome(page);

    // A second check-in starts empty again, and lists the first one.
    await page.goto('/#/symptoms');
    await expect(pressed).toHaveCount(0);
    await expect(page.getByText('Heart racing (moderate), stomach cramps (mild)')).toBeVisible();
  });

  test('"I feel fine today" asks before clearing symptoms', async ({ page }) => {
    await page.goto('/#/symptoms');
    await page.getByRole('button', { name: /Heart racing or fluttering/ }).click();
    await page.getByRole('button', { name: /Stomach cramps/ }).click();
    await page.getByRole('button', { name: 'I feel fine today' }).click();
    const dialog = page.getByRole('dialog', { name: 'Feeling fine after all?' });
    await expect(dialog).toContainText('You tapped 2 symptoms: heart racing or fluttering, and stomach cramps.');
    await dialog.getByRole('button', { name: 'No, go back' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.symptom__toggle[aria-pressed="true"]')).toHaveCount(2);

    await page.getByRole('button', { name: 'I feel fine today' }).click();
    await dialog.getByRole('button', { name: 'Yes, clear them' }).click();
    await savedToHome(page);
    await page.goto('/#/symptoms');
    await expect(page.getByText('Feeling fine')).toBeVisible();
  });

  test('"I feel fine today" saves right away when nothing is checked', async ({ page }) => {
    await page.goto('/#/symptoms');
    await page.getByRole('button', { name: 'I feel fine today' }).click();
    await savedToHome(page);
  });
});
