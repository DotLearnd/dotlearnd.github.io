// End-to-end tests for Korkai. They run against the live site (E2E_BASE_URL, default
// https://dotlearnd.github.io) and its Supabase project. See e2e/TEST-CASES.md for every case.
//   npm run e2e                      all projects
//   npx playwright test --project=desktop e2e/learn.spec.ts
import { defineConfig, devices } from '@playwright/test';

const CI = !!process.env.CI;
const baseURL = (process.env.E2E_BASE_URL || 'https://dotlearnd.github.io').replace(/\/?$/, '/');
// Specs that create accounts and posts: one worker, so the two shared test accounts are never used twice at once.
const ACCOUNT_SPECS = /(account|community)\.spec\.ts$/;

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e-results/artifacts',
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  reporter: [['list'], ['json', { outputFile: 'e2e-results/results.json' }]],
  use: {
    baseURL,
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    contextOptions: { reducedMotion: 'reduce' },
  },
  // python.spec.ts (PY-*) runs in the desktop project; it downloads Pyodide from cdn.jsdelivr.net.
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: [ACCOUNT_SPECS, /mobile\.spec\.ts$/],
    },
    {
      name: 'desktop-accounts',
      use: { ...devices['Desktop Chrome'] },
      testMatch: ACCOUNT_SPECS,
      workers: 1,
      timeout: 120_000,
    },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'] },
      grep: /@mobile/,
      testIgnore: ACCOUNT_SPECS,
    },
  ],
});
