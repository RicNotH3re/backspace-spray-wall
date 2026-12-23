import { defineConfig } from '@playwright/test';

/** Checks the real build, with a stand-in for Supabase. Run `npm run e2e:built`. */
export default defineConfig({
  testDir: 'tests/built',
  timeout: 30_000,
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5300/site/', viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 },
  webServer: { command: 'node tests/built/serve.mjs dist-test 5300 5301', url: 'http://localhost:5300/site/', reuseExistingServer: false },
});
