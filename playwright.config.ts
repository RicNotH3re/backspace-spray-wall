import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 20_000,
  expect: { timeout: 6_000 },
  fullyParallel: true,
  workers: 3,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5199', viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, permissions: ['clipboard-read', 'clipboard-write'] },
  webServer: { command: 'npx vite --mode demo --port 5199 --strictPort', url: 'http://localhost:5199', reuseExistingServer: true },
});
