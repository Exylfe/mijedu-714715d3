// Base Playwright test/expect re-export for E2E specs.
// (Previously re-exported from `lovable-agent-playwright-config`, which is not
// an installed dependency — see playwright.config.ts. Extend here if custom
// fixtures are ever needed.)
export { test, expect } from '@playwright/test';
