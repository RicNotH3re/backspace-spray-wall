import { expect, test, type Page } from '@playwright/test';

const SUPABASE = 'http://localhost:5301';
type Asked = { path: string; body?: unknown; key?: string };
const asked = async (page: Page) => (await (await page.request.get(`${SUPABASE}/asked`)).json()) as Asked[];

/** Opens the site and waits until its files are kept on the phone and used from there. */
async function openKept(page: Page) {
  await page.goto('./');
  await expect(page.getByRole('link', { name: /Built Different/ })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await expect(page.getByRole('link', { name: /Built Different/ })).toBeVisible();
}

test('shows the wall from Supabase, then opens again with no signal', async ({ page, context }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  await page.goto('./');
  await expect(page.getByRole('link', { name: /Built Different/ })).toContainText('V5');
  expect((await asked(page)).find((a) => a.path === '/rest/v1/rpc/wall_data')).toMatchObject({ body: { p_wall: null }, key: 'sb_publishable_test' });
  await openKept(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('img', { name: 'Backspace spray wall' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('No signal. This is what was loaded last.');
  await expect(page.getByRole('link', { name: /Built Different/ })).toBeVisible();
  expect(problems).toEqual([]);
});

test('someone signed in stays signed in with no signal', async ({ page, context }) => {
  await page.addInitScript(() => localStorage.setItem('sb-localhost-auth-token', JSON.stringify({ access_token: 'jas-token', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'j' } })));
  await openKept(page);
  await expect(page.getByRole('link', { name: 'Your page' }).locator('img')).toHaveAttribute('src', /bat/);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Your page' }).locator('img')).toHaveAttribute('src', /bat/);
  await page.getByRole('link', { name: /Built Different/ }).click();
  await page.getByRole('button', { name: 'Sent it' }).click();
  await expect(page.getByRole('dialog', { name: 'Log a send' })).toBeVisible();
});

test('a wall photo kept on the phone can still go into a backup or the hold finder', async ({ page }) => {
  await openKept(page);
  const photo = `${SUPABASE}/storage/v1/object/public/walls/00000000-0000-4000-8000-000000000001/photo.jpg`;
  await page.evaluate((src) => new Promise((done) => { const i = new Image(); i.onload = done; i.onerror = done; i.src = src; }), photo);
  await page.waitForFunction(async () => (await (await caches.open('wall-photos')).keys()).length > 0);
  expect(await page.evaluate((src) => fetch(src).then((r) => r.status, (e) => String(e)), photo)).toBe(200);
});

test('signing in goes to Google through Supabase and asks to come back here', async ({ page }) => {
  await page.goto('./#/join');
  await asked(page);
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(page.getByText('google')).toBeVisible();
  const url = new URL(page.url());
  expect(url.pathname).toBe('/auth/v1/authorize');
  expect(url.searchParams.get('provider')).toBe('google');
  expect(url.searchParams.get('redirect_to')).toBe('http://localhost:5300/site/');
  expect(url.searchParams.get('code_challenge')).toBeTruthy();
});

test('the hand font, doodles and home screen files are all there', async ({ page, request }) => {
  const missing: string[] = [];
  page.on('response', (r) => { if (r.status() === 404) missing.push(r.url()); });
  await page.goto('./');
  await expect(page.getByRole('link', { name: /Built Different/ })).toBeVisible();
  expect(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('30px "Backspace Hand"')))).toBe(true);
  for (const file of ['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'brand/doodles/frog.webp', 'models/holds-detect.onnx', 'models/sam-encoder.onnx', 'models/sam-decoder.onnx']) expect((await request.get(file)).status(), file).toBe(200);
  expect(missing).toEqual([]);
});

test('the privacy page opens from the climbs and from joining, with or without the kept files', async ({ page }) => {
  await openKept(page);
  await page.getByRole('link', { name: 'Privacy' }).click();
  await expect(page).toHaveURL('http://localhost:5300/site/privacy.html');
  await expect(page.getByRole('heading', { name: 'Privacy' })).toBeVisible();
  for (const said of ['Google gives this site your name, email address and profile photo', 'Nobody using the site can see them', 'Ask at the gym']) await expect(page.getByText(said)).toBeVisible();
  await page.getByRole('link', { name: 'Back to climbs' }).click();
  await expect(page.getByRole('link', { name: /Built Different/ })).toBeVisible();
  await page.goto('./#/join');
  await page.getByRole('link', { name: 'What happens to your details' }).click();
  await expect(page.getByRole('heading', { name: 'Privacy' })).toBeVisible();
});

test('the privacy page can be read without running any code', async ({ request }) => {
  const page = await request.get('privacy.html');
  expect(page.status()).toBe(200);
  expect(await page.text()).toContain('Google gives this site your name, email address and profile photo');
});

test('the front page says what the site is and links to privacy, even before any code runs', async ({ page, request }) => {
  const html = await (await request.get('./')).text();
  for (const said of ['alt="Backspace spray wall"', 'Look at, set and log climbs on the Backspace spray wall.', 'href="./privacy.html"']) expect(html).toContain(said);
  expect(html.match(/src="([^"]*logo.svg)"/)![1]).toBe('./brand/logo.svg');
  await page.goto('./');
  await expect(page.getByRole('link', { name: /Built Different/ })).toBeVisible();
  await expect(page.getByText('Look at, set and log climbs on the Backspace spray wall.')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Privacy' })).toHaveCount(1);
});

test('the privacy page says whose it is and covers what Google asks for', async ({ page }) => {
  await page.goto('./privacy.html');
  await expect(page.getByRole('heading', { name: 'Privacy policy' })).toBeVisible();
  for (const said of ['Backspace spray wall', 'How Google details are used', 'Where it is kept', 'Changing or deleting it']) await expect(page.getByText(said).first()).toBeVisible();
});

test('a new version takes over by itself the next time the site is opened', async ({ page }) => {
  await openKept(page);
  // The phone has an old version: one without this mark. The server now has a newer one.
  await page.request.post('http://localhost:5300/newer');
  await page.reload();
  await expect(page.locator('meta[name="newer"]')).toBeAttached({ timeout: 10_000 });
  await expect(page.getByRole('link', { name: /Built Different/ })).toBeVisible();
});

test('the file that proves to Google whose site this is stays put', async ({ request }) => {
  const file = await request.get('googlef1db980cabeb08b3.html');
  expect((await file.text()).trim()).toBe('google-site-verification: googlef1db980cabeb08b3.html');
});

test('the logo is white on the black page, and black on white in the icons', async ({ page }) => {
  await page.goto('./');
  const logo = page.getByRole('img', { name: 'Backspace spray wall' });
  await expect(logo).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  expect(await (await page.request.get('brand/logo.svg')).text()).toContain('<path fill="#fff"');
  const colours = await page.evaluate(async (files) => Promise.all(files.map(async (file) => {
    const img = new Image();
    img.src = file;
    await img.decode();
    const c = new OffscreenCanvas(64, 64).getContext('2d')!;
    c.drawImage(img, 0, 0, 64, 64);
    const d = c.getImageData(0, 0, 64, 64).data;
    let dark = 0, coloured = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 200 && d[i] < 128) dark++; if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 12) coloured++; }
    return { file, edge: d[4 * (32 * 64 + 2)], hasInk: dark > 20, coloured };
  })), ['tab-icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']);
  for (const c of colours) expect(c).toMatchObject({ edge: 255, hasInk: true, coloured: 0 });
});

test('a shared link shows the logo, also when a chat app cuts the picture to a square', async ({ page, request }) => {
  const html = await (await request.get('./')).text();
  const tag = (name: string) => html.match(new RegExp(`<meta property="${name}" content="([^"]*)"`))?.[1];
  expect(tag('og:title')).toBe('Backspace spray wall');
  expect(tag('og:url')).toBe('https://ricnoth3re.github.io/backspace-spray-wall/');
  const picture = tag('og:image')!;
  expect(picture).toMatch(/^https:\/\/ricnoth3re\.github\.io\/backspace-spray-wall\/[\w-]+\.png$/); // chat apps need the whole address
  await page.goto('./');
  const seen = await page.evaluate(async (file) => {
    const img = new Image();
    img.src = file;
    await img.decode();
    const c = new OffscreenCanvas(img.width, img.height).getContext('2d')!;
    c.drawImage(img, 0, 0);
    const d = c.getImageData(0, 0, img.width, img.height).data;
    let left = img.width, right = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 128) { const x = (i / 4) % img.width; left = Math.min(left, x); right = Math.max(right, x); }
    return { width: img.width, height: img.height, corner: [d[0], d[1], d[2]], left, right };
  }, picture.split('/').at(-1)!);
  expect(seen).toMatchObject({ width: 1200, height: 630, corner: [255, 255, 255] });
  expect(seen.left).toBeGreaterThan((1200 - 630) / 2);
  expect(seen.right).toBeLessThan((1200 + 630) / 2);
});
