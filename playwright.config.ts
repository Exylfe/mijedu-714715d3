import { defineConfig, devices } from '@playwright/test';

// Self-contained Playwright config. Previously imported
// `lovable-agent-playwright-config/config`, which is not an installed
// dependency (the Lovable wrapper was dropped during dep hardening) — that
// made `npx playwright test` fail at import time. This config replaces it:
// it serves the production build via `vite preview` and runs Chromium only.

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list']],
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
