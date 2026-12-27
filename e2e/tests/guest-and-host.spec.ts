import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { firstBookingLink, HOST_STATE } from './helpers';

/**
 * What the two people this product is for are told: a guest whose time was just taken, and
 * a host reading or changing their own calendar.
 */
const API_URL = process.env.API_BASE_URL ?? 'http://localhost:4000';
const GUEST_ZONE = 'Europe/Madrid';
const HOST_ZONE = 'America/Santiago';

test.use({ storageState: HOST_STATE, timezoneId: GUEST_ZONE });

interface Slot {
  startUtc: string;
  startInGuestTz: string;
}

async function openSlots(request: APIRequestContext, eventTypeId: string): Promise<Slot[]> {
  const query = new URLSearchParams({
    from: new Date().toISOString(),
    to: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    tz: GUEST_ZONE,
  });
  const res = await request.get(`${API_URL}/public/event-types/${eventTypeId}/slots?${query}`);
  expect(res.ok()).toBe(true);
  return (await res.json()) as Slot[];
}

/** Book from outside the page, the way another guest would. */
async function bookAs(request: APIRequestContext, eventTypeId: string, slot: Slot, name: string) {
  const res = await request.post(`${API_URL}/public/bookings`, {
    data: {
      eventTypeId,
      startUtc: slot.startUtc,
      guestName: name,
      guestEmail: 'other@example.com',
      guestTimezone: GUEST_ZONE,
    },
  });
  expect(res.status()).toBe(201);
}

/**
 * A day with room on it. The two browsers run at the same time against one calendar, so
 * each works from its own end of the month.
 */
function pickDay(slots: Slot[], browserName: string): Slot[] {
  const days = [...new Set(slots.map((s) => s.startInGuestTz.slice(0, 10)))].filter(
    (day) => slots.filter((s) => s.startInGuestTz.startsWith(day)).length >= 6,
  );
  const day = browserName === 'firefox' ? days.at(-1)! : days[1]!;
  return slots.filter((s) => s.startInGuestTz.startsWith(day));
}

async function showDay(page: Page, slot: Slot) {
  const day = slot.startInGuestTz.slice(0, 10);
  const label = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`));
  const button = page.getByRole('button', { name: new RegExp(`^${label}, \\d+ times? available`) });
  await expect(page.locator('button.slot').first()).toBeVisible({ timeout: 15_000 });
  if (!(await button.isVisible())) await page.getByRole('button', { name: 'Next month' }).click();
  await button.click();
}

const clock = (slot: Slot) => slot.startInGuestTz.slice(11, 16);

test('a guest whose time was just taken is told so, and books another', async ({
  page,
  request,
  browserName,
}) => {
  // Two bookings and two sessions in one test.
  test.slow();
  const link = await firstBookingLink(page);
  const eventTypeId = link.split('/').pop()!;
  const day = pickDay(await openSlots(request, eventTypeId), browserName);
  const [wanted, , , other] = day as [Slot, Slot, Slot, Slot];

  await page.goto(link);
  await showDay(page, wanted);
  await page.getByRole('button', { name: clock(wanted), exact: true }).click();
  await page.getByLabel('Name').fill('Late Guest');
  await page.getByLabel('Email').fill('late@example.com');
  await bookAs(request, eventTypeId, wanted, 'Quick Guest');
  await page.getByRole('button', { name: `Confirm ${clock(wanted)}` }).click();

  await expect(page.locator('.refusal')).toContainText('Pick another time');
  // The time that is gone is no longer offered.
  await expect(page.getByRole('button', { name: clock(wanted), exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: clock(other), exact: true }).click();
  await expect(page.locator('.refusal')).toHaveCount(0);
  await expect(page.getByLabel('Name')).toHaveValue('Late Guest');
  await expect(page.getByLabel('Email')).toHaveValue('late@example.com');
  await page.getByRole('button', { name: `Confirm ${clock(other)}` }).click();

  // The receipt answers what, with whom and when, on the clock the guest picked from.
  await expect(page).toHaveURL(/\/booking\//);
  await expect(page.locator('.receipt-when')).toContainText(`at ${clock(other)}`);
  await expect(page.getByRole('main')).toContainText(`${GUEST_ZONE} time`);
  await expect(page.getByRole('main')).toContainText('Intro Call');
  await expect(page.getByRole('main')).toContainText('with Demo Host');

  // The host reads the same booking on their own clock.
  const hostTime = new Intl.DateTimeFormat('en-US', {
    timeZone: HOST_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(other.startUtc));
  expect(hostTime).not.toBe(clock(other));
  await page.goto('/dashboard/bookings');
  await expect(page.getByText(`Times are in your timezone, ${HOST_ZONE}`)).toBeVisible();
  const row = page
    .getByRole('row')
    .filter({ has: page.locator(`time[datetime="${other.startUtc}"]`) });
  await expect(row.locator('time')).toContainText(hostTime);
  await expect(row).toContainText('Intro Call');
  await expect(row).toContainText('Late Guest');
});

test('times that fail to load can be asked for again', async ({ page }) => {
  const link = await firstBookingLink(page);
  await page.route('**/slots?**', (route) => route.abort());
  await page.goto(link);
  await expect(page.getByText('The available times could not be loaded.')).toBeVisible();
  await page.unroute('**/slots?**');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('button.slot').first()).toBeVisible();
});

test('a dead booking link says who can fix it', async ({ page }) => {
  const res = await page.goto('/book/no-such-event');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'This booking link does not work any more',
  );
  await expect(page.getByText('Ask the person who sent it')).toBeVisible();
});

test('a day that ends before it starts is refused, not dropped', async ({ page }) => {
  await page.goto('/dashboard/availability');
  await page.getByLabel('Mon end time').fill('08:00');
  await page.getByRole('button', { name: 'Save availability' }).click();
  await expect(page.locator('.error')).toHaveText(
    'Mon: the end time has to be after the start time.',
  );
  await page.reload();
  await expect(page.getByLabel('Mon', { exact: true })).toBeChecked();
  await expect(page.getByLabel('Mon end time')).toHaveValue('17:00');

  await page.getByRole('button', { name: 'Save availability' }).click();
  await expect(page.getByText('Saved. Guests see these hours now.')).toBeVisible();
});

test('an event type is priced in money, copied in one click and deleted in two', async ({
  page,
}) => {
  const title = `Priced ${Date.now()}`;
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => void (document.title = text) },
    });
  });
  await page.goto('/dashboard/event-types/new');
  await page.getByLabel('Title').fill(title);
  await expect(page.getByLabel('Slug')).toHaveValue(title.toLowerCase().replace(' ', '-'));
  await page.getByLabel('Price').fill('forty');
  await page.getByRole('button', { name: 'Create event type' }).click();
  await expect(page.locator('.error')).toContainText('Write the price as an amount');
  await page.getByLabel('Price').fill('49.90');
  await page.getByRole('button', { name: 'Create event type' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const row = page.getByRole('row').filter({ hasText: title });
  await expect(row).toContainText('$49.90');
  const path = await row.getByRole('link', { name: 'Open' }).getAttribute('href');
  await row.getByRole('button', { name: 'Copy link' }).click();
  await expect(row.getByRole('status')).toHaveText('Link copied');
  await expect(page).toHaveTitle(new URL(path!, page.url()).href);

  await row.getByRole('button', { name: `Delete ${title}` }).click();
  await row.getByRole('button', { name: 'Keep it' }).click();
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: `Delete ${title}` }).click();
  await row.getByRole('button', { name: 'Delete event type' }).click();
  await expect(row).toHaveCount(0);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('picking a time brings the form to the guest', async ({ page }) => {
    await page.goto(await firstBookingLink(page));
    await page.locator('button.slot').first().click();
    await expect(page.getByRole('button', { name: /^Confirm/ })).toBeInViewport({ ratio: 1 });
  });

  test('a booking shows its status without scrolling sideways', async ({ page, request }) => {
    const eventTypeId = (await firstBookingLink(page)).split('/').pop()!;
    const slots = await openSlots(request, eventTypeId);
    // The middle of the month, away from the days the test above works on.
    const slot = slots[Math.floor(slots.length / 2)]!;
    await request.post(`${API_URL}/public/bookings`, {
      data: {
        eventTypeId,
        startUtc: slot.startUtc,
        guestName: 'Phone Guest',
        guestEmail: 'phone@example.com',
        guestTimezone: GUEST_ZONE,
      },
    });
    await page.goto('/dashboard/bookings');
    const badge = page.locator('.badge').first();
    await expect(badge).toBeVisible();
    const box = (await badge.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  });
});
