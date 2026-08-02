import { test, expect } from '../playwright-fixture';

// Public smoke tests — no credentials required. They run against the real
// production build (vite preview) and the real Supabase project (the anon
// key is public), so they are true end-to-end checks of the boot path:
// SPA serving, routing, auth gating, and the sign-in surface.

test.describe('smoke', () => {
  test('app boots and redirects unauthenticated visitors to /auth', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page).toHaveURL(/\/auth$/, { timeout: 20_000 });

    // Auth page headline + sign-in form render
    await expect(page.getByRole('heading', { name: /sign in to mijedu/i })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#auth-email')).toBeVisible();
    await expect(page.locator('#auth-password')).toBeVisible();

    // No uncaught exceptions on the boot path
    expect(pageErrors).toEqual([]);
  });

  test('auth page exposes the sign-in form fields and submit action', async ({ page }) => {
    await page.goto('/auth');
    await expect(page.locator('#auth-email')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#auth-password')).toBeVisible();

    const signIn = page.getByRole('button', { name: /sign in/i });
    await expect(signIn).toBeVisible();
    await expect(signIn).toBeEnabled();

    // Toggle switches to sign-up, which adds the nickname + tribe fields
    await page.getByRole('button', { name: /sign up/i }).click();
    await expect(page.locator('#auth-nickname')).toBeVisible();
    await expect(page.getByText('Select your tribe')).toBeVisible();
  });

  test('unknown routes render the 404 page', async ({ page }) => {
    await page.goto('/this-route-does-not-exist');
    await expect(page.getByRole('heading', { name: '404' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/oops! page not found/i)).toBeVisible();
  });
});
