import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests against the running stack (web :3000, api, worker, mailpit :8025).
 * Start everything first (see README), then: bun run test:browser
 * Demo data is needed: bun run db:seed && bun scripts/demo-products.ts
 */
export default defineConfig({
  testDir: "tests/browser",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "tests/browser/report" }]],
  outputDir: "tests/browser/results",
  use: {
    baseURL: process.env.WEB ?? "http://localhost:3000",
    locale: "th-TH",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    channel: process.env.PLAYWRIGHT_CHANNEL,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } } }],
});
