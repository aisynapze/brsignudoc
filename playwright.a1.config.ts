import { defineConfig, devices } from "@playwright/test";

// Standalone fixture, no real signing routes, database, or app build.
const port = 3191;
export default defineConfig({
  testDir: "./e2e/a1-browser",
  testMatch: "**/*.browser.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90000,
  expect: { timeout: 20000 },
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${port}`,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: {
    command: `bun run dev e2e/a1-browser/fixture --port ${port}`,
    url: `http://localhost:${port}`,
    timeout: 180000,
    reuseExistingServer: false,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  },
});
