import { expect, open, test } from './help.ts';

test('a visitor who taps Sent it joins and comes back to that climb', async ({ page }) => {
  await open(page);
  await page.getByRole('link', { name: /Rail Fail/ }).click();
  await page.getByRole('button', { name: 'Sent it' }).click();
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await page.getByLabel('Gym code').fill('nope');
  await page.getByLabel('Your name').fill('  Mei  Lin ');
  await page.getByRole('radio', { name: 'frog' }).check({ force: true });
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByRole('alert')).toHaveText('That code is not right. Ask at the gym.');
  await page.getByLabel('Gym code').fill('crimp');
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByRole('heading', { name: 'Rail Fail' })).toBeVisible();
  await page.getByRole('link', { name: 'Back' }).click();
  await page.getByRole('link', { name: 'Me', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mei Lin' })).toBeVisible();
});

test('joining needs a name', async ({ page }) => {
  await open(page, '/join', 'new');
  await page.getByLabel('Gym code').fill('CRIMP');
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByRole('alert')).toHaveText('Add a name first.');
});

test('a visitor sent to join from Set can go back to the climbs', async ({ page }) => {
  await open(page);
  await page.getByRole('link', { name: 'Set a climb' }).click();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('link', { name: /Rail Fail/ })).toBeVisible();
});
