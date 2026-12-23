import { expect, test, type BrowserContext } from '@playwright/test';

const WALL = '00000000-0000-4000-8000-000000000001', HOLD = (n: number) => `00000000-0000-4000-8000-0000000001${n}0`;
const square = (x: number, y: number) => [[x, y], [x + 60, y], [x + 60, y + 60], [x, y + 60]];
const wall = { id: WALL, status: 'live', photo: `${WALL}/photo.jpg`, thumb: `${WALL}/thumb.jpg`, width: 800, height: 900, publishedAt: '2026-12-23T00:00:00Z', archivedAt: null };
const data = {
  wall, holds: [1, 2].map((n) => ({ id: HOLD(n), wallId: WALL, outline: square(300, n * 300), area: 3600, source: 'ai', createdBy: null })),
  climbs: [{ id: '00000000-0000-4000-8000-000000000009', wallId: WALL, setterId: 'o', name: 'Built Different', grade: 5, feet: 'follow', note: '', status: 'up', createdAt: '2026-12-23T00:00:00Z', holds: [{ holdId: HOLD(2), role: 'start' }, { holdId: HOLD(1), role: 'top' }] }],
  logs: [], votes: [], profiles: [{ id: 'o', name: 'Sam', doodle: 'frog', isOwner: true }],
};
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=', 'base64');

/** Answers like Supabase would, and notes how the site asked. */
async function supabase(context: BrowserContext) {
  const asked: { path: string; body: unknown; key?: string }[] = [];
  await context.route('https://example.supabase.co/**', async (route) => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (path.startsWith('/storage/')) return route.fulfill({ body: JPEG, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' } });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    asked.push({ path, body: req.postDataJSON(), key: req.headers().apikey });
    return route.fulfill({ json: path.endsWith('/wall_data') ? data : null, headers: { 'access-control-allow-origin': '*' } });
  });
  return asked;
}

test('shows the wall from Supabase, then opens again with no signal', async ({ page, context }) => {
  const asked = await supabase(context);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  await page.goto('./');
  await expect(page.getByRole('link', { name: /Built Different/ })).toContainText('V5');
  expect(asked.find((a) => a.path === '/rest/v1/rpc/wall_data')).toMatchObject({ body: { p_wall: null }, key: 'sb_publishable_test' });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForFunction(() => caches.keys().then((k) => k.some((n) => n.includes('precache'))));
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByRole('link', { name: /Built Different/ })).toBeVisible();

  await context.setOffline(true);
  await context.unroute('https://example.supabase.co/**');
  await page.reload();
  await expect(page.getByRole('img', { name: 'Backspace spray wall' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('No signal. This is what was loaded last.');
  await expect(page.getByRole('link', { name: /Built Different/ })).toBeVisible();
  expect(problems).toEqual([]);
});

test('signing in goes to Google through Supabase and asks to come back here', async ({ page, context }) => {
  await supabase(context);
  let went = '';
  await context.route('https://example.supabase.co/auth/v1/authorize**', (route) => { went = route.request().url(); return route.fulfill({ body: 'google' }); });
  await page.goto('./#/join');
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect.poll(() => went).toContain('provider=google');
  const url = new URL(went);
  expect(url.searchParams.get('redirect_to')).toBe('http://localhost:5300/site/');
  expect(url.searchParams.get('code_challenge')).toBeTruthy();
});

test('the hand font, doodles and home screen files are all there', async ({ page, context, request }) => {
  await supabase(context);
  const missing: string[] = [];
  page.on('response', (r) => { if (r.status() === 404) missing.push(r.url()); });
  await page.goto('./');
  await expect(page.getByRole('link', { name: /Built Different/ })).toBeVisible();
  expect(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('30px "Backspace Hand"')))).toBe(true);
  for (const file of ['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'brand/doodles/frog.webp', 'models/holds-detect.onnx', 'models/sam-encoder.onnx', 'models/sam-decoder.onnx']) expect((await request.get(file)).status(), file).toBe(200);
  expect(missing).toEqual([]);
});
