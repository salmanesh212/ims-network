import { defineConfig } from "@playwright/test";

// End-to-end tests against the LOCAL stack only (docs/local-development.md).
// Uses an installed Edge or Chrome via `channel`, so no browser download is needed.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 480_000,
  expect: { timeout: 45_000 },
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "msedge",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev:local",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
