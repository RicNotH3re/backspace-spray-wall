import type { Page } from '@playwright/test';
import { ask, expect, open, tapHold, test } from './help.ts';

/** A photo with one bright corner, optionally stored on its side the way phones do. */
const photo = async (page: Page, sideways = false) => Buffer.from(await page.evaluate(async (turn) => {
  const c = new OffscreenCanvas(600, 400); const x = c.getContext('2d')!;
  x.fillStyle = '#333'; x.fillRect(0, 0, 600, 400); x.fillStyle = '#f00'; x.fillRect(0, 0, 150, 100);
  const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg' })).arrayBuffer());
  const exif = [0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
  return btoa(String.fromCharCode(...(turn ? [...bytes.slice(0, 2), ...exif, ...bytes.slice(2)] : bytes)));
}, sideways), 'base64');
const choose = async (page: Page, buffer: Buffer, name = 'wall.jpg') => page.getByLabel('Choose a photo').setInputFiles({ name, mimeType: 'image/jpeg', buffer });

test('from a photo to a new wall, with the old one archived', async ({ page }) => {
  await open(page, '/me', 'owner');
  await page.getByRole('link', { name: 'Wall settings' }).click();
  await page.getByRole('link', { name: 'Add a new wall' }).click();
  await choose(page, await photo(page));
  await expect(page.getByRole('slider')).toHaveCount(4);
  await page.getByRole('button', { name: 'Use this photo' }).click();
  await expect(page.getByText('Found 13 holds')).toBeVisible();

  await tapHold(page, 0);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('12 holds')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('13 holds')).toBeVisible();

  // A hold it missed: one tap outlines it.
  await page.touchscreen.tap(...((await ask(page, 'bareSpot')) as [number, number]));
  await expect(page.getByText('14 holds')).toBeVisible();

  page.once('dialog', (d) => { expect(d.message()).toBe('This archives the current wall and its 4 climbs. People can still look, not log. Go ahead?'); d.accept(); });
  await page.getByRole('button', { name: 'Put this wall up' }).click();
  await expect(page.getByText('The wall is up')).toBeVisible();
  await page.getByRole('link', { name: 'See the wall' }).click();
  await expect(page.getByText('Nobody has set anything. Go on then.')).toBeVisible();
  await page.getByRole('link', { name: 'Old walls' }).click();
  await expect(page.getByRole('link', { name: /4 climbs/ })).toBeVisible();
});

test('a sideways phone photo comes out upright', async ({ page }) => {
  await open(page, '/settings/add', 'owner');
  await choose(page, await photo(page, true));
  await expect(page.locator('.crop')).toHaveAttribute('data-size', '400x600');
  // Stored top left, turned a quarter clockwise, is top right.
  const [r] = await page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('.crop canvas')!; return [...c.getContext('2d')!.getImageData(c.width - 10, 10, 1, 1).data]; });
  expect(r).toBeGreaterThan(200);
});

test('a file that is not a photo says so', async ({ page }) => {
  await open(page, '/settings/add', 'owner');
  await choose(page, Buffer.from('not a photo'), 'IMG_1.heic');
  await expect(page.getByRole('alert')).toHaveText('Can’t read that photo. Save it as a JPEG and try again.');
});

test('a hold in a climb can be redrawn but not deleted', async ({ page }) => {
  await open(page, '/settings', 'owner');
  await page.getByRole('link', { name: 'Fix holds' }).click();
  await tapHold(page, 0);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('A hold that is part of a climb can’t be deleted.');
  await expect(page.getByText('13 holds')).toBeVisible();
});

test('if the finder can’t run, the holds can still be drawn', async ({ page }) => {
  await open(page, '/settings/add', 'owner');
  await ask(page, 'finderBroken');
  await choose(page, await photo(page));
  await page.getByRole('button', { name: 'Use this photo' }).click();
  await expect(page.getByRole('alert')).toHaveText('The hold finder could not run here. Try a computer, or draw the holds by hand.');
  await expect(page.getByRole('button', { name: 'Draw a hold' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Find holds' })).toBeVisible();
});

test('a backup can be loaded as a new wall with its climbs', async ({ page }) => {
  await open(page, '/', 'owner');
  await expect(page.locator('.climb-row')).toHaveCount(4);
  const names = await page.locator('.climb-row .hand').allInnerTexts();
  await page.goto('/#/settings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^backspace-wall-\d{4}-\d\d-\d\d\.zip$/);
  await page.getByLabel('Load a wall file').setInputFiles(await download.path());
  await expect(page.getByText('13 holds')).toBeVisible();
  await expect(page.getByText('4 climbs are ready to go up with it.')).toBeVisible();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Put this wall up' }).click();
  await page.getByRole('link', { name: 'See the wall' }).click();
  await expect(page.locator('.climb-row')).toHaveCount(4);
  expect(await page.locator('.climb-row .hand').allInnerTexts()).toEqual(names);
  await expect(page.getByRole('link', { name: /Rail Fail/ })).toContainText('Set by Sam, no sends yet');
});

test('missed holds tapped quickly one after another are all kept', async ({ page }) => {
  await open(page, '/settings', 'owner');
  await page.getByRole('link', { name: 'Fix holds' }).click();
  await expect(page.getByText('13 holds')).toBeVisible();
  await ask(page, 'slow', 400);
  const spots = [await ask(page, 'bareSpot'), await ask(page, 'bareSpot', true)] as [number, number][];
  for (const spot of spots) await page.touchscreen.tap(...spot);
  await expect(page.getByText('15 holds')).toBeVisible();
});

test('a wall file that only half loads leaves nothing behind', async ({ page }) => {
  await open(page, '/settings', 'owner');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()]);
  await ask(page, 'failAfter', 'save_climb', 2);
  await page.getByLabel('Load a wall file').setInputFiles(await download.path());
  await expect(page.getByRole('alert')).toHaveText('No signal. Nothing was lost, try again.');
  await page.getByRole('link', { name: 'Back' }).click();
  await page.getByRole('link', { name: 'Wall settings' }).click();
  await expect(page.getByText('Up now')).toBeVisible();
  await expect(page.getByText('Not finished')).toHaveCount(0);
});

test('gym code, QR code and blocking', async ({ page }) => {
  await open(page, '/settings', 'owner');
  await expect(page.getByLabel('Gym code')).toHaveValue('CRIMP');
  await page.getByLabel('Gym code').fill('sloper');
  await page.getByRole('button', { name: 'Save code' }).click();
  await expect(page.getByLabel('Gym code')).toHaveValue('SLOPER');
  await expect(page.getByRole('img', { name: 'QR code for this site' })).toHaveAttribute('src', /^data:image\/png/);
  const jas = page.locator('.member', { hasText: 'jas' });
  await jas.getByRole('button', { name: 'Block' }).click();
  await expect(jas.getByRole('button', { name: 'Unblock' })).toBeVisible();
  await expect(page.locator('.member', { hasText: 'Sam' }).getByRole('button')).toHaveCount(0);
});

test('deleting an old wall takes typing the word', async ({ page }) => {
  await open(page, '/settings', 'owner');
  page.once('dialog', (d) => d.accept('no'));
  await page.getByRole('button', { name: 'Delete this old wall' }).click();
  await expect(page.getByRole('button', { name: 'Delete this old wall' })).toBeVisible();
  page.once('dialog', (d) => d.accept('delete'));
  await page.getByRole('button', { name: 'Delete this old wall' }).click();
  await expect(page.getByRole('button', { name: 'Delete this old wall' })).toHaveCount(0);
});

test('wall settings are the owner’s alone', async ({ page }) => {
  for (const path of ['/settings', '/settings/add']) {
    await open(page, path, 'jas');
    await expect(page.getByText('Only the owner can open this.')).toBeVisible();
  }
});
