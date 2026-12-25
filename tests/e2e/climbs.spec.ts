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

test('the coloured ring goes around a hold, never over it', async ({ page }) => {
  await open(page);
  await page.getByRole('link', { name: /Rail Fail/ }).click();
  await page.locator('.wall-inner').waitFor();
  await page.waitForTimeout(400);
  // Hold 9 is blue and is a top, so its ring is red. Look just inside its edge, and just outside.
  const [edge, y] = await page.evaluate(() => { const r = document.querySelector('.wall-inner')!.getBoundingClientRect(); const scale = r.width / 900; return [r.left + 372 * scale, r.top + 500 * scale]; });
  const shot = (await page.screenshot()).toString('base64');
  const [inside, outside] = await page.evaluate(async ([png, points]) => {
    const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
    const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d')!;
    c.drawImage(bmp, 0, 0);
    const k = bmp.width / innerWidth;
    return points.map(([px, py]) => [...c.getImageData(Math.round(px * k), Math.round(py * k), 1, 1).data.slice(0, 3)]);
  }, [shot, [[edge - 3, y], [edge + 1.2, y]]] as [string, number[][]]);
  expect(inside[2]).toBeGreaterThan(inside[0] + 60);
  expect(outside[0]).toBeGreaterThan(outside[2] + 60);
});

test('the white outlines get thinner as the wall gets smaller on screen', async ({ page }) => {
  await open(page, '/set', 'jas');
  await page.locator('.wall-inner').waitFor();
  const width = () => page.evaluate(() => { const scale = document.querySelector('.wall-inner')!.getBoundingClientRect().width / 900; return parseFloat(getComputedStyle(document.querySelector('.outline')!).strokeWidth) * scale; });
  const small = await width();
  await page.mouse.move(200, 300);
  await page.mouse.wheel(0, -900);
  await expect.poll(width).toBeGreaterThan(small * 1.3);
  expect(await width()).toBeLessThan(1.5);
});

test('the bottom bar stands apart from the page, and a line marks where you are', async ({ page }) => {
  await open(page, '/', 'jas');
  const look = () => page.evaluate(() => {
    const nav = document.querySelector('.nav')!;
    const line = (text: string) => { const a = [...nav.querySelectorAll('a')].find((x) => x.textContent === text)!; const s = getComputedStyle(a, '::after'); return s.content !== 'none' && parseFloat(s.height) >= 3; };
    return { bar: getComputedStyle(nav).backgroundColor, page: getComputedStyle(document.body).backgroundColor, climbs: line('Climbs'), me: line('Me') };
  });
  const list = await look();
  expect(list.bar).not.toBe(list.page);
  expect(list).toMatchObject({ climbs: true, me: false });
  await page.getByRole('link', { name: 'Me', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'jas' })).toBeVisible();
  expect(await look()).toMatchObject({ climbs: false, me: true });
});

test('sorts by grade both ways, and Back keeps it', async ({ page }) => {
  await open(page);
  const grades = async () => (await page.locator('.climb-row .grade').allInnerTexts()).map((g) => Number(g.slice(1)));
  await expect(page.locator('.climb-row')).toHaveCount(4);
  await page.getByLabel('Sort').selectOption('Easiest first');
  await expect.poll(grades).toEqual([0, 2, 4, 7]);
  await page.getByLabel('Sort').selectOption('Hardest first');
  await expect.poll(grades).toEqual([7, 4, 2, 0]);
  await page.locator('.climb-row').first().click();
  await expect(page.locator('.wall-view')).toBeVisible();
  await page.goBack();
  await expect.poll(grades).toEqual([7, 4, 2, 0]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
