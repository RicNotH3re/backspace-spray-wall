import { ask, expect, open, tapHold, test } from './help.ts';

const role = (page: any, name: string) => page.getByRole('button', { name, exact: true }).click();

test('sets a climb from start to finish', async ({ page }) => {
  await open(page, '/', 'jas');
  await page.getByRole('link', { name: 'Set a climb' }).click();
  await expect(page.getByRole('status')).toHaveText('Tap one or two holds to start on.');
  await tapHold(page, 0);
  await expect(page.getByRole('status')).toHaveText('Match on this one, or tap a second for the other hand.');
  await role(page, 'Hands and feet');
  await tapHold(page, 3); await tapHold(page, 4);
  await role(page, 'Feet only');
  await tapHold(page, 5);
  await role(page, 'Top');
  await tapHold(page, 9); await tapHold(page, 10);
  await expect(page.getByRole('status')).toHaveText('One hand on each.');
  await page.getByRole('button', { name: 'Name it' }).click();
  await page.getByLabel('What is it called').fill('Two Tops');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Harder' }).click();
  await page.getByRole('radio', { name: /Any feet/ }).check({ force: true });
  await page.getByLabel(/Anything to know/).fill('Gaston catch');
  await page.getByRole('button', { name: 'Put it up' }).dblclick();
  await expect(page.getByText('OK climb hard')).toBeVisible();
  await page.getByRole('link', { name: 'See all climbs' }).click();
  await expect(page.getByRole('link', { name: /Two Tops/ })).toContainText('V4');
  expect(await ask(page, 'climb', 'Two Tops')).toEqual({ count: 1, setter: 'jas', feet: 'any', note: 'Gaston catch', roles: { start: 1, hand: 2, foot: 1, top: 2 } });
});

test('can’t go on without a start and a top, or with a third', async ({ page }) => {
  await open(page, '/set', 'jas');
  await page.getByRole('button', { name: 'Name it' }).click();
  await expect(page.getByRole('status')).toHaveText('Pick a start hold first.');
  await tapHold(page, 0); await tapHold(page, 1); await tapHold(page, 2);
  await expect(page.getByRole('status')).toHaveText('Two is the limit. Tap one to remove it.');
  await tapHold(page, 1);
  await page.getByRole('button', { name: 'Name it' }).click();
  await expect(page.getByRole('status')).toHaveText('Pick a top hold first.');
});

test('a small hold on a volume can be picked, and so can the volume', async ({ page }) => {
  await open(page, '/set', 'jas');
  await tapHold(page, 12);
  expect(await ask(page, 'picked')).toEqual([12]);
  await tapHold(page, 11);
  expect(await ask(page, 'picked')).toEqual([11, 12]);
});

test('a hold the AI missed can be drawn, and is there for everyone', async ({ page }) => {
  await open(page, '/set', 'jas');
  const spot = (await ask(page, 'bareSpot')) as [number, number];
  await page.touchscreen.tap(...spot);
  await expect(page.getByText('No hold outlined there yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Draw it' }).click();
  await expect(page.getByRole('status')).toHaveText('Trace around the hold with one finger.');
  const [x, y] = (await ask(page, 'bareSpot')) as [number, number];
  await page.mouse.move(x + 24, y); await page.mouse.down();
  for (let a = 0; a <= 12; a++) await page.mouse.move(x + 24 * Math.cos(a / 2), y + 24 * Math.sin(a / 2));
  await page.mouse.up();
  await page.getByRole('button', { name: 'Use this hold' }).click();
  await expect(page.getByText('Hold added. Everyone can use it now.')).toBeVisible();
  expect(await ask(page, 'drawnHolds')).toBe(1);
  expect(((await ask(page, 'picked')) as number[]).length).toBe(1);
});

test('a drawing that is too small says so', async ({ page }) => {
  await open(page, '/set', 'jas');
  await page.getByRole('button', { name: 'Draw a missing hold' }).click();
  await page.touchscreen.tap(...((await ask(page, 'bareSpot')) as [number, number]));
  await expect(page.getByRole('status')).toHaveText('That outline is too small. Draw around the whole hold.');
  await page.getByRole('button', { name: 'Stop drawing' }).click();
  await expect(page.getByRole('button', { name: 'Name it' })).toBeVisible();
});

test('a drawing can be redone without saving it', async ({ page }) => {
  await open(page, '/set', 'jas');
  await page.getByRole('button', { name: 'Draw a missing hold' }).click();
  const [x, y] = (await ask(page, 'bareSpot')) as [number, number];
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 30, y); await page.mouse.move(x + 30, y + 30); await page.mouse.move(x, y + 30); await page.mouse.up();
  await page.getByRole('button', { name: 'Redo' }).click();
  expect(await ask(page, 'drawnHolds')).toBe(0);
});

test('leaving half way keeps the holds', async ({ page }) => {
  await open(page, '/set', 'jas');
  await tapHold(page, 0);
  await page.getByRole('button', { name: 'Top', exact: true }).click();
  await tapHold(page, 9);
  await page.getByRole('link', { name: 'Cancel' }).click();
  await page.getByRole('link', { name: 'Set a climb' }).click();
  expect(await ask(page, 'picked')).toEqual([0, 9]);
  await page.getByRole('button', { name: 'Clear' }).click();
  expect(await ask(page, 'picked')).toEqual([]);
});

test('a draft is only for its setter', async ({ page }) => {
  await open(page, '/set', 'jas');
  await tapHold(page, 0);
  await page.getByRole('button', { name: 'Top', exact: true }).click();
  await tapHold(page, 9);
  await page.getByRole('button', { name: 'Name it' }).click();
  await page.getByRole('button', { name: 'Keep as a draft' }).click();
  await expect(page.getByText('No prob')).toBeVisible();
  await page.getByRole('link', { name: 'See all climbs' }).click();
  await expect(page.locator('.climb-row').first()).toContainText('Draft');
  await ask(page, 'signInAs', 'wei');
  await expect(page.locator('.climb-row').first()).not.toContainText('Draft');
});

test('after someone else logs it, the setter can still fix the name', async ({ page }) => {
  await open(page, '/', 'jas');
  await page.getByRole('link', { name: /Rail Fail/ }).click();
  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page.getByText('Someone has logged this climb, so only its name and note can change.')).toBeVisible();
  await page.getByLabel('What is it called').fill('Rail Fail 2');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'Rail Fail 2' })).toBeVisible();
});

test('a visitor is asked to join first', async ({ page }) => {
  await open(page);
  await page.getByRole('link', { name: 'Set a climb' }).click();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
});
