import { ask, expect, open, test } from './help.ts';

const climb = async (page: any, who: any, name: RegExp) => { await open(page, '/', who); await page.getByRole('link', { name }).click(); };

test('there are no words on the picture: the colours say it, and the key under it explains them', async ({ page }) => {
  await climb(page, null, /Slow Burn/);
  await expect(page.locator('.ring-start[d^="M"]')).toHaveCount(1);
  await expect(page.locator('.wall-view')).toHaveText('');
  await expect(page.locator('.key')).toHaveText(/Start.*Hands and feet.*Feet only.*Top/);
});

test('counts tries, then a send in three', async ({ page }) => {
  await climb(page, 'jas', /Slow Burn/);
  const more = page.getByRole('button', { name: 'One more try' });
  await more.click(); await more.click(); await more.click();
  await expect.poll(() => ask(page, 'logs', 'Slow Burn 2.0')).toEqual([{ who: 'jas', tries: 3, sent: false }]);
  await page.getByRole('button', { name: 'Sent it' }).click();
  await page.getByRole('button', { name: 'V1', exact: true }).click();
  await page.getByRole('button', { name: '4 out of 5' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Ugly send')).toBeVisible();
  await expect(page.getByText('Still counts. Logged in 3 tries.')).toBeVisible();
  expect(await ask(page, 'logs', 'Slow Burn 2.0')).toEqual([{ who: 'jas', tries: 3, sent: true }]);
  expect(await ask(page, 'votes', 'Slow Burn 2.0')).toEqual([{ who: 'jas', grade: 1, stars: 4 }]);
});

test('first try is a flash, and tapping Save twice logs it once', async ({ page }) => {
  await climb(page, 'jas', /Slow Burn/);
  await page.getByRole('button', { name: 'Sent it' }).click();
  await page.getByRole('button', { name: 'Save' }).dblclick();
  await expect(page.getByText('Show off')).toBeVisible();
  await expect(page.getByText('Logged as a flash.')).toBeVisible();
  expect(await ask(page, 'logs', 'Slow Burn 2.0')).toEqual([{ who: 'jas', tries: 1, sent: true }]);
});

test('with no signal the sheet stays, with what was typed', async ({ page }) => {
  await climb(page, 'jas', /Slow Burn/);
  await page.getByRole('button', { name: 'Sent it' }).click();
  await page.getByRole('button', { name: '5 out of 5' }).click();
  await ask(page, 'offline', true);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toHaveText('No signal. Nothing was lost, try again.');
  await expect(page.getByRole('button', { name: '5 out of 5' })).toHaveAttribute('aria-pressed', 'true');
  await ask(page, 'offline', false);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Show off')).toBeVisible();
});

test('the setter sees no grade vote on their own climb', async ({ page }) => {
  await climb(page, 'jas', /Rail Fail/);
  await page.getByRole('button', { name: 'Sent it' }).click();
  await expect(page.getByText('Any good')).toBeVisible();
  await expect(page.getByText('Feels like')).toHaveCount(0);
});

test('a send can be taken back', async ({ page }) => {
  await climb(page, 'jas', /Slow Burn/);
  await page.getByRole('button', { name: 'Sent it' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForTimeout(500); // the button ignores the second half of a double tap
  await page.getByRole('button', { name: 'Back to it' }).click();
  await page.getByRole('button', { name: 'Sent today' }).click();
  await page.getByRole('button', { name: 'Take it back' }).click();
  await expect(page.getByRole('button', { name: 'Sent it' })).toBeVisible();
  expect(await ask(page, 'logs', 'Slow Burn 2.0')).toEqual([{ who: 'jas', tries: 1, sent: false }]);
});

test('Share copies the climb’s own link', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: undefined }); });
  await climb(page, null, /Slow Burn/);
  await page.getByRole('button', { name: 'Share' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
});

test('a climb that is gone says so', async ({ page }) => {
  await open(page, '/climb/00000000-0000-4000-8000-00000000dead');
  await expect(page.getByText('That climb is gone.')).toBeVisible();
});

test('the setter can edit and delete, others can’t', async ({ page }) => {
  await climb(page, 'jas', /Rail Fail/);
  await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible();
  await climb(page, 'wei', /Slow Burn/);
  await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);
});
