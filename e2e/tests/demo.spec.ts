import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Records the README's demo GIF.
 *
 * It is a test rather than a script on purpose: it drives the app through the
 * same pages and selectors `booking-flow.spec.ts` asserts against, so the demo
 * cannot show a flow the suite does not cover, and it breaks loudly when the
 * product does.
 *
 * Excluded from the normal run by `grepInvert` in playwright.config.ts.
 * Record with: ./scripts/demo-gif.sh
 */

const SHOTS = join(__dirname, '..', 'demo-shots');
let frame = 0;

async function shot(page: Page, label: string): Promise<void> {
  // No frame may show test plumbing: a 13-digit epoch-milliseconds number in
  // visible text is a leaked uniqueness suffix (an email, a slug, a title).
  // innerText skips form fields, and a typed value is as visible as any label.
  const fields = await page
    .locator('input:not([type=hidden]), textarea')
    .evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value).join(' '));
  const visible = `${await page.locator('body').innerText()} ${fields}`;
  expect(visible, `frame "${label}" shows a timestamp`).not.toMatch(/\b1\d{12}\b/);
  // The number prefix orders the frames for ImageMagick, which globs
  // lexicographically rather than by creation time.
  await page.screenshot({ path: join(SHOTS, `${String(frame++).padStart(2, '0')}-${label}.png`) });
}

test.describe('@demo', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('records the guest booking, then what the host sees', async ({ page, browser }) => {
    await mkdir(SHOTS, { recursive: true });

    // Unique per run: the database is reseeded, but the seed only resets its
    // own demo host, so a fixed signup email would collide on the second run.
    // Never shown: the dashboard greets the host by name, and the guard in
    // shot() fails any frame that prints a timestamp.
    const stamp = Date.now();
    const hostEmail = `demo+${stamp}@booking.local`;
    const slug = `demo-${stamp}`;

    // --- Host setup, unrecorded. The GIF is the repo's cover image, and a
    // client judging a booking product wants the guest's page first, not the
    // forms behind it. Each step is still asserted, so the demo cannot skip one.
    await page.goto('/signup');
    await page.getByLabel('Name').fill('Ada Lovelace');
    await page.getByLabel('Email').fill(hostEmail);
    await page.getByLabel('Password', { exact: true }).fill('E2eStr0ngPass');
    // The honeypot rejects submissions faster than a human could fill the
    // form, so the wait is required, not cosmetic.
    await page.waitForTimeout(2200);
    await page.getByRole('button', { name: 'Sign up' }).click();
    await page.waitForURL(/\/dashboard$/);

    // Weekly availability, stored in the host's local wall clock.
    await page.goto('/dashboard/availability');
    for (let day = 1; day <= 5; day++) {
      const checkbox = page.locator(`input[name="enabled-${day}"]`);
      if (!(await checkbox.isChecked())) await checkbox.check();
    }
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/dashboard/availability') && r.request().method() === 'POST',
      ),
      page.getByRole('button', { name: 'Save availability' }).click(),
    ]);

    await page.goto('/dashboard/event-types/new');
    await page.getByLabel('Title').fill('Intro Call');
    await page.getByLabel('Slug (kebab-case)').fill(slug);
    await page.getByLabel('Duration (minutes)').fill('30');
    await page.getByLabel('Price (cents, 0 = free)').fill('0');
    await page.getByRole('button', { name: 'Create event type' }).click();
    await page.waitForURL(/\/dashboard$/);

    // The public link is read from the dashboard rather than constructed: the
    // route keys on the event type id, because a slug is only unique per host.
    const bookingLink = await page.locator('a[href^="/book/"]').first().getAttribute('href');
    if (!bookingLink) throw new Error('demo: no public booking link on the dashboard');

    // --- Recorded: the guest's side first, in a browser with no session, so
    // the header is what a guest sees. Slots are resolved from the host's
    // wall-clock availability into absolute UTC and rendered in the guest's zone.
    const guestContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const guest = await guestContext.newPage();
    await guest.goto(bookingLink);
    await guest.locator('button.slot').first().waitFor({ timeout: 15_000 });
    await guest.waitForLoadState('networkidle');
    await expect(guest.getByRole('link', { name: 'Dashboard' })).toHaveCount(0);
    await shot(guest, 'public-booking-page');

    await guest.locator('button.slot').first().click();
    await guest.getByLabel('Name').fill('Grace Hopper');
    await guest.getByLabel('Email').fill('grace@example.com');
    await shot(guest, 'slot-selected');

    await guest.getByRole('button', { name: /Confirm/ }).click();
    await guest.waitForURL(/\/booking\//);
    await guest.waitForLoadState('networkidle');
    await shot(guest, 'confirmed');
    await guestContext.close();

    // --- Then the host's side: the booking just made, and the availability
    // it was cut from.
    await page.goto('/dashboard/bookings');
    await expect(page.getByText('Grace Hopper')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await shot(page, 'host-bookings');

    await page.goto('/dashboard/availability');
    await page.waitForLoadState('networkidle');
    await shot(page, 'availability');
  });
});
