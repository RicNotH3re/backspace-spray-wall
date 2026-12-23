import { expect, test as base, type Page } from '@playwright/test';

/** Opens the demo wall, signed in as one of its people or as a visitor. */
export async function open(page: Page, path = '/', who: 'owner' | 'jas' | 'wei' | 'new' | null = null) {
  await page.addInitScript((w) => { (window as any).demoWho = w; }, who);
  await page.goto(`/#${path}`);
  await expect(page.locator('body[data-ready]')).toBeAttached({ timeout: 15_000 });
}

/** Taps a demo hold by its number, wherever the wall is panned or zoomed. */
export async function tapHold(page: Page, n: number) {
  await page.locator('.wall-inner').waitFor();
  const at = await page.evaluate((i) => (window as any).demo.holdOnScreen(i), n);
  await page.touchscreen.tap(at[0], at[1]);
}

/** Asks the demo database directly. */
export const ask = async (page: Page, what: string, ...args: unknown[]) => {
  if (what === 'bareSpot') await page.locator('.wall-inner').waitFor();
  return page.evaluate(([w, a]) => (window as any).demo.ask(w, ...(a as unknown[])), [what, args] as const);
};

export const test = base.extend<{ noErrors: void }>({
  noErrors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await use();
    expect(errors).toEqual([]);
  }, { auto: true }],
});
export { expect };
