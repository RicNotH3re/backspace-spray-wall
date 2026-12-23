import { expect, open, test } from './help.ts';

test('my page counts old walls too, and only I can change it', async ({ page }) => {
  await open(page, '/me', 'wei');
  await expect(page.getByRole('heading', { name: 'wei' })).toBeVisible();
  await expect(page.locator('.stats')).toHaveText(/2\s*sends\s*1\s*flash\s*V4\s*hardest/);
  await expect(page.locator('.chart-bar')).toHaveCount(5);
  await page.getByRole('button', { name: 'Change name or doodle' }).click();
  await page.getByLabel('Your name').fill('Wei the second');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Wei the second' })).toBeVisible();
});

test('someone else’s page is only for looking', async ({ page }) => {
  await open(page, '/', 'wei');
  await page.getByRole('link', { name: /Rail Fail/ }).click();
  await page.getByRole('link', { name: 'jas', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'jas' })).toBeVisible();
  await expect(page.getByText('No sends yet. Go climb.')).toBeVisible();
  await expect(page.getByRole('link', { name: /Old Faithful/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Change name or doodle' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
});

test('signing out', async ({ page }) => {
  await open(page, '/me', 'wei');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.goto('/#/me');
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
});
