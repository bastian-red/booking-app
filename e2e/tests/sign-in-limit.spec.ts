import { expect, test, type Browser } from '@playwright/test';

/** Attempts per minute, in apps/api/src/auth/auth.controller.ts. */
const LIMIT = 10;

async function visitor(browser: Browser, address: string) {
  const context = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': address } });
  const page = await context.newPage();
  await page.goto('/login');
  return async () => {
    // An account nobody else in the suite signs in to: attempts count per account too.
    await page.getByLabel('Email').fill(`${address}@test.local`);
    await page.getByLabel('Password').fill('not the password');
    await Promise.all([
      page.waitForResponse((response) => response.request().method() === 'POST'),
      page.getByRole('button', { name: 'Log in' }).click(),
    ]);
    return page.locator('main').getByRole('alert');
  };
}

test('one visitor using up their attempts leaves the next one theirs', async ({ browser }) => {
  // A fresh address per run: the count lives in Redis for a minute.
  const octet = () => 1 + Math.floor(Math.random() * 250);
  const guess = await visitor(browser, `198.51.${octet()}.${octet()}`);
  for (let n = 0; n < LIMIT; n++) {
    await expect(await guess()).toHaveText('Invalid email or password');
  }
  await expect(await guess()).toHaveText('Too many attempts. Wait a few minutes and try again.');

  const other = await visitor(browser, `203.0.${octet()}.${octet()}`);
  await expect(await other()).toHaveText('Invalid email or password');
});
