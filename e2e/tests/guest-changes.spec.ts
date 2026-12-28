import { expect, test, type Page } from '@playwright/test';
import { firstBookingLink, GUEST_ZONE, HOST_STATE, openSlots, showDay, type Slot } from './helpers';

/** What a guest can do after picking: read another clock, cancel, and find a lost link. */
test.use({ storageState: HOST_STATE, timezoneId: GUEST_ZONE });

/**
 * A time of its own. Every spec and both browsers book on one calendar at once: the first
 * days, the middle and the last one belong to guest-and-host.spec.ts.
 */
async function ownSlot(page: Page, link: string, dayIndex: number): Promise<Slot> {
  const slots = await openSlots(page.request, link.split('/').pop()!);
  const days = [...new Set(slots.map((s) => s.startInGuestTz.slice(0, 10)))].filter(
    // form-errors.spec.ts opens Saturdays for a moment.
    (day) => ![0, 6].includes(new Date(day).getUTCDay()),
  );
  const day = days[dayIndex]!;
  return slots.filter((s) => s.startInGuestTz.startsWith(day))[1]!;
}

test('a guest reads the times on another clock, books, and cancels', async ({
  page,
  browserName,
}) => {
  test.slow();
  const link = await firstBookingLink(page);
  const slot = await ownSlot(page, link, browserName === 'firefox' ? 6 : 5);
  const madrid = slot.startInGuestTz.slice(11, 16);
  await page.goto(link);
  await showDay(page, slot);
  await page.getByRole('button', { name: madrid, exact: true }).click();
  await page.getByLabel('Name').fill('Zone Guest');

  await page.getByLabel('Times in').selectOption('UTC');
  const confirm = page.getByRole('button', { name: /^Confirm / });
  await expect(confirm).toBeEnabled();
  await expect(confirm).not.toHaveText(`Confirm ${madrid}`);
  // The same time, still picked, on the other clock. What was typed is kept.
  await expect(page.locator('button.slot[aria-pressed="true"]')).toHaveCount(1);
  await expect(page.getByLabel('Name')).toHaveValue('Zone Guest');
  await page.getByLabel('Email').fill('zone@example.com');
  await confirm.click();

  await expect(page).toHaveURL(/\/booking\/.+/);
  await expect(page.getByRole('main')).toContainText('UTC time');

  await page.getByRole('button', { name: 'Cancel this booking' }).click();
  await expect(page.getByRole('button', { name: 'Keep it' })).toBeFocused();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.locator('.badge')).toHaveText(/confirmed/i);
  await page.getByRole('button', { name: 'Cancel this booking' }).click();
  await page.getByRole('button', { name: 'Yes, cancel it' }).click();
  await expect(page.locator('.badge')).toHaveText(/cancelled/i);
  await expect(page.getByRole('button', { name: 'Cancel this booking' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Book another time' })).toBeVisible();
});

test('a picked time that is gone on the other clock is let go of, and says so', async ({
  page,
}) => {
  const link = await firstBookingLink(page);
  const slot = await ownSlot(page, link, 7);
  // Somebody else takes it before the second list is asked for.
  await page.route(/\/slots\?.*tz=UTC/, async (route) => {
    const response = await route.fetch();
    const slots = (await response.json()) as Slot[];
    await route.fulfill({ response, json: slots.filter((s) => s.startUtc !== slot.startUtc) });
  });
  await page.goto(link);
  await showDay(page, slot);
  await page.getByRole('button', { name: slot.startInGuestTz.slice(11, 16), exact: true }).click();
  await page.getByLabel('Name').fill('Slow Guest');

  await page.getByLabel('Times in').selectOption('UTC');
  await expect(page.getByText('That time was just taken.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Confirm / })).toHaveCount(0);
  await page.locator('button.slot').first().click();
  await expect(page.getByLabel('Name')).toHaveValue('Slow Guest');
});

test('a lost link is asked for by email, and the page keeps the secret', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Find your booking' }).click();
  await page.getByLabel('Email').fill('nobody@example.com');
  await page.getByRole('button', { name: 'Email me my bookings' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText(
    'If nobody@example.com has coming bookings',
  );
});

test('a day can have two sets of hours, and overlapping ones are refused', async ({
  page,
  browserName,
}) => {
  // One calendar and one save button for it: one browser is enough.
  test.skip(browserName !== 'chromium');
  await page.goto('/dashboard/availability');
  await page.getByRole('button', { name: 'Add hours on Fri' }).click();
  await page.getByLabel('Fri start time 2').fill('16:00');
  await page.getByLabel('Fri end time 2').fill('19:00');
  await page.getByRole('button', { name: 'Save availability' }).click();
  await expect(page.locator('.error')).toHaveText(
    'Fri: two of the hours overlap. Change one or remove it.',
  );

  await page.getByLabel('Fri start time 2').fill('18:00');
  await page.getByRole('button', { name: 'Save availability' }).click();
  await expect(page.getByText('Saved. Guests see these hours now.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Fri start time 2')).toHaveValue('18:00');

  await page.getByRole('button', { name: 'Remove Fri 18:00 to 19:00' }).click();
  await page.getByRole('button', { name: 'Save availability' }).click();
  await expect(page.getByText('Saved. Guests see these hours now.')).toBeVisible();
});
