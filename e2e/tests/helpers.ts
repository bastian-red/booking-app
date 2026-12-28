import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { join } from 'node:path';

/**
 * Where `auth.setup.ts` parks the signed-in session for the rest of the suite.
 * Gitignored: it holds a real session cookie.
 */
export const HOST_STATE = join(__dirname, '..', '.auth', 'host.json');

/**
 * Shared fixtures for specs that need a signed-in host.
 *
 * The credentials are the seed's, not a fresh signup: signup is rate-limited by
 * the honeypot's minimum fill time (2s per attempt), and a suite that signs up
 * once per test pays that cost on every route. The seed host also owns the two
 * event types and the weekly availability the booking routes need, so a
 * seeded sign-in reaches states a fresh account cannot.
 *
 * See packages/db/prisma/seed.ts.
 */
export const HOST = {
  email: 'demo@booking.local',
  password: 'password123',
} as const;

/** Sign in through the real form, so the session cookie is the real one. */
export async function signIn(page: Page, who: typeof HOST = HOST): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(who.email);
  await page.getByLabel('Password', { exact: true }).fill(who.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

/**
 * The public booking URL of the seed host's first event type.
 *
 * Read from the dashboard rather than hardcoded, because the route keys on the
 * event type's generated id and not on its slug (a slug is only unique per
 * host). Requires an already signed-in page.
 */
export async function firstBookingLink(page: Page): Promise<string> {
  await page.goto('/dashboard');
  const link = page.locator('a[href^="/book/"]').first();
  await expect(link).toBeVisible();
  const href = await link.getAttribute('href');
  if (!href) throw new Error('no booking link on the dashboard — is the DB seeded?');
  return href;
}

export const API_URL = process.env.API_BASE_URL ?? 'http://localhost:4000';
export const GUEST_ZONE = 'Europe/Madrid';

export interface Slot {
  startUtc: string;
  startInGuestTz: string;
}

export async function openSlots(request: APIRequestContext, eventTypeId: string): Promise<Slot[]> {
  const query = new URLSearchParams({
    from: new Date().toISOString(),
    to: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    tz: GUEST_ZONE,
  });
  const res = await request.get(`${API_URL}/public/event-types/${eventTypeId}/slots?${query}`);
  expect(res.ok()).toBe(true);
  return (await res.json()) as Slot[];
}

/** Open the calendar on the day of a slot, in the next month if that is where it is. */
export async function showDay(page: Page, slot: Slot) {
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
