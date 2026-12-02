import { defineConfig, devices } from '@playwright/test';

const origin = 'http://127.0.0.1:4173';
const base = process.env.BASE_PATH ?? '';
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: process.env.CI ? 2 : 3,
  use: { baseURL: `${origin}${base}/`, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } }
  ],
  webServer: {
    command: 'node tests/e2e/serve-build.mjs',
    url: `${origin}${base}/`,
    timeout: 45_000,
    reuseExistingServer: !process.env.CI
  }
});
