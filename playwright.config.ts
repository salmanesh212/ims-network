import { defineConfig, devices } from "@playwright/test";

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
    trace: "retain-on-failure",
  },
  projects: [
    // Desktop browser: the installed Edge (or Chrome via PLAYWRIGHT_CHANNEL), no download needed.
    { name: "desktop", testIgnore: /ios-[a-z]+\.spec\.ts/, use: { channel: process.env.PLAYWRIGHT_CHANNEL ?? "msedge" } },
    // iPhone Safari: WebKit engine (npx playwright install webkit) with the iPhone 15 profile.
    { name: "ios-safari", testMatch: /ios-[a-z]+\.spec\.ts/, use: { ...devices["iPhone 15"] } },
  ],
  webServer: {
    command: "npm run dev:local",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
