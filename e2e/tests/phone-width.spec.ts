import { expect, test, type Page } from '@playwright/test';
import { HOST_STATE } from './helpers';

/**
 * No page may be wider than a phone. The tables become labelled records at this width, so
 * a booking's status and an event type's actions are on the screen, not off its right edge.
 */
test.use({ viewport: { width: 390, height: 844 }, storageState: HOST_STATE });

async function expectNoSidewaysScroll(page: Page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, `${page.url()} is wider than the screen`).toBeLessThanOrEqual(390);
}

test('the dashboard fits a phone', async ({ page }) => {
  await page.goto('/dashboard');
  // An empty table is never too wide, so wait for a row.
  await expect(page.locator('a[href^="/book/"]').first()).toBeVisible();
  await expectNoSidewaysScroll(page);

  for (const path of [
    '/dashboard/bookings',
    '/dashboard/availability',
    '/dashboard/event-types/new',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('main')).toBeVisible();
    await expectNoSidewaysScroll(page);
  }
});
