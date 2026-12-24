import { expect, open, test } from './help.ts';

const names = (page: any) => page.locator('.climb-row .hand').allTextContents();

test('newest first, with the grade most people gave it', async ({ page }) => {
  await open(page);
  expect((await names(page))[0]).toBe('Slow Burn 2.0');
  await expect(page.getByRole('link', { name: /Rail Fail/ })).toContainText('V4');
  await expect(page.getByRole('link', { name: /Rail Fail/ })).toContainText('2 sends');
});

test('filters by sent and by grade, and Back keeps the filter', async ({ page }) => {
  await open(page, '/', 'wei');
  await page.getByRole('button', { name: 'Sent', exact: true }).click();
  await expect(page.locator('.climb-row')).toHaveCount(1);
  await expect(page.getByRole('link', { name: /Rail Fail/ })).toContainText('You sent it');
  await page.getByRole('button', { name: 'Not sent' }).click();
  await expect(page.getByRole('link', { name: /Rail Fail/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'All' }).click();
  await page.getByLabel('From').selectOption('V4');
  await page.getByLabel('To', { exact: true }).selectOption('V4');
  await expect(page.locator('.climb-row')).toHaveCount(1);
  await page.getByRole('link', { name: /Rail Fail/ }).click();
  await page.goBack();
  await expect(page.locator('.climb-row')).toHaveCount(1);
});

test('two filters changed at once are both kept', async ({ page }) => {
  await open(page, '/', 'wei');
  await expect(page.locator('.climb-row')).toHaveCount(4);
  await page.evaluate(() => {
    [...document.querySelectorAll<HTMLButtonElement>('.tabs button')].find((b) => b.textContent === 'Sent')!.click();
    const to = document.querySelector<HTMLSelectElement>('select[aria-label="To"]')!;
    to.value = '9';
    to.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('9');
  await expect(page.getByRole('button', { name: 'Sent', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.climb-row')).toHaveCount(1);
});

test('nothing that matches says so', async ({ page }) => {
  await open(page);
  await page.getByLabel('From').selectOption('V17');
  await expect(page.getByText('Nothing at that grade. Go on, set one.')).toBeVisible();
});

test('long and emoji names stay inside the screen', async ({ page }) => {
  await open(page);
  await expect(page.locator('.climb-row').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  for (const box of await page.locator('.climb-row .hand').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().right))) expect(box).toBeLessThanOrEqual(340);
});

test('an old wall can be looked at, not set on', async ({ page }) => {
  await open(page, '/', 'jas');
  await page.getByRole('link', { name: 'Old walls' }).click();
  await page.getByRole('link', { name: /1 climb/ }).click();
  await expect(page.getByRole('link', { name: /Old Faithful/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Set a climb' })).toHaveCount(0);
  await page.getByRole('link', { name: /Old Faithful/ }).click();
  await expect(page.getByText('This wall is archived, so nothing new can be logged.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sent it' })).toHaveCount(0);
});
