import { test, expect } from '../playwright-fixture';
import * as esbuild from 'esbuild';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

// ESM-compatible __dirname (Playwright transpiles specs to ESM when the
// package is "type": "module").
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Browser-level verification of WindowVirtualList (src/components/WindowVirtualList.tsx).
// The feed page itself is auth-gated, so instead of logging in we bundle a
// self-contained fixture (src/fixtures/virtual-list-fixture.tsx) with esbuild
// and inject it into a blank page. This proves the real window-virtualization
// mechanics in a real browser: bounded DOM, dynamic item heights via
// measureElement, scrollMargin handling, and onEndReached firing.

declare global {
  interface Window {
    __mijeduVirtualCount?: number;
    __mijeduVirtualEndFired?: number;
  }
}

const FIXTURE_SRC = path.join(__dirname, '..', 'src', 'fixtures', 'virtual-list-fixture.tsx');
const BUNDLE_OUT = path.join(__dirname, '.tmp', 'virtual-list-fixture.js');

test.describe('WindowVirtualList', () => {
  test.beforeAll(async () => {
    fs.mkdirSync(path.dirname(BUNDLE_OUT), { recursive: true });
    await esbuild.build({
      entryPoints: [FIXTURE_SRC],
      bundle: true,
      format: 'iife',
      jsx: 'automatic',
      platform: 'browser',
      target: 'es2020',
      outfile: BUNDLE_OUT,
    });
  });

  test('mounts a bounded subset, virtualizes on scroll, and fires onEndReached', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({ path: BUNDLE_OUT });

    // (a) Only a small subset of the 120 items is mounted at once.
    const mounted = await page.locator('[data-index]').count();
    expect(mounted).toBeGreaterThanOrEqual(3);
    expect(mounted).toBeLessThan(40);
    await expect(page.locator('[data-index="0"]')).toBeVisible();
    // The last item is not mounted until you scroll down to it.
    expect(await page.locator('[data-index="119"]').count()).toBe(0);
    // onEndReached must not fire just from mounting.
    expect(await page.evaluate(() => window.__mijeduVirtualEndFired ?? 0)).toBe(0);
    expect(await page.evaluate(() => window.__mijeduVirtualCount)).toBe(120);

    // (b) Scrolling to the bottom fires onEndReached, which appends more items.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect
      .poll(
        () => page.evaluate(() => window.__mijeduVirtualEndFired ?? 0),
        { timeout: 10_000 },
      )
      .toBeGreaterThan(0);
    await expect
      .poll(
        () => page.evaluate(() => window.__mijeduVirtualCount ?? 0),
        { timeout: 10_000 },
      )
      .toBeGreaterThan(120);

    // (c) No uncaught page errors during mount or scrolling.
    expect(pageErrors).toEqual([]);
  });
});
