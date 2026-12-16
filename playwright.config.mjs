import { defineConfig, devices } from 'playwright/test';

const baseURL = 'http://127.0.0.1:4173';
const desktop = { width: 1440, height: 900 };
export default defineConfig({
  testDir: './tests/e2e',
  outputDir: process.env.INJECT_BROKEN_SAVE ? 'test-results/negative' : 'test-results/e2e',
  workers: 1,
  timeout: 60000,
  forbidOnly: true,
  reporter: [['list'], ['./tests/e2e/helpers/reporter.mjs']],
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
  },
  use: {
    baseURL, serviceWorkers: 'block',
    trace: 'retain-on-failure', screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], browserName: 'chromium', viewport: desktop } },
    { name: 'webkit-desktop', use: { ...devices['Desktop Safari'], browserName: 'webkit', viewport: desktop } },
    { name: 'webkit-tablet', use: { ...devices['iPad (gen 7)'], browserName: 'webkit',
      viewport: { width: 810, height: 1080 }, hasTouch: true, isMobile: true } },
  ],
});
