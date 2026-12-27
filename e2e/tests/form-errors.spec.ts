import { expect, test } from '@playwright/test';
import { HOST, HOST_STATE } from './helpers';

/**
 * A form that comes back with an error keeps what was typed. React 19 clears a form's
 * fields after its action runs, error or not; `lib/submit-form.ts` prevents it.
 */
test('a failed login keeps the email', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(HOST.email);
  await page.getByLabel('Password', { exact: true }).fill('not-the-password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.locator('.error')).toHaveText('Invalid email or password');
  await expect(page.getByLabel('Email')).toHaveValue(HOST.email);
});

test('a name made only of spaces is refused, on the sign-up form', async ({ page }) => {
  const email = `blank+${Date.now()}@e2e.local`;
  await page.goto('/signup');
  await page.getByLabel('Name').fill('   ');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('E2eStr0ngPass');
  // The honeypot refuses anything sent sooner than two seconds after the page opened.
  await page.waitForTimeout(2200);
  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page.locator('.error')).toContainText(/name/i);
  await expect(page).toHaveURL(/\/signup/);
  await expect(page.getByLabel('Email')).toHaveValue(email);
});

test.describe('as a host', () => {
  test.use({ storageState: HOST_STATE });

  test('an event type with a taken slug keeps every field', async ({ page }) => {
    await page.goto('/dashboard/event-types/new');
    await page.getByLabel('Title').fill('Second intro');
    await page.getByLabel('Slug').fill('intro-call');
    await page.getByLabel('Description').fill('Typed once');
    await page.getByLabel('Duration').fill('45');
    await page.getByLabel('Active').uncheck();
    await page.getByRole('button', { name: 'Create event type' }).click();
    await expect(page.locator('.error')).toBeVisible();
    await expect(page.getByLabel('Title')).toHaveValue('Second intro');
    await expect(page.getByLabel('Description')).toHaveValue('Typed once');
    await expect(page.getByLabel('Duration')).toHaveValue('45');
    await expect(page.getByLabel('Active')).not.toBeChecked();
  });

  test('saving the week keeps it on screen and after a reload', async ({ page }) => {
    await page.goto('/dashboard/availability');
    const saturday = page.getByLabel('Sat', { exact: true });
    const start = page.getByLabel('Sat start time');
    await saturday.check();
    await start.fill('10:15');
    const saved = page.waitForResponse((r) => r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Save availability' }).click();
    expect((await saved).ok()).toBe(true);
    await expect(page.getByRole('button', { name: 'Save availability' })).toBeEnabled();
    await expect(saturday).toBeChecked();
    await expect(start).toHaveValue('10:15');

    await page.reload();
    await expect(saturday).toBeChecked();
    await expect(start).toHaveValue('10:15');

    // Put the week back: other specs book against the seeded availability.
    await saturday.uncheck();
    const restored = page.waitForResponse((r) => r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Save availability' }).click();
    expect((await restored).ok()).toBe(true);
  });
});
