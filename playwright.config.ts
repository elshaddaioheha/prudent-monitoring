import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_URL ?? "http://localhost:3000";
export default defineConfig({
  testDir: "tests/e2e", timeout: 240_000, expect: { timeout: 20_000 }, workers: 1, reporter: "list",
  use: { baseURL, screenshot: "only-on-failure", ...devices["Desktop Chrome"], channel: process.env.E2E_CHANNEL ?? "msedge" },
  webServer: process.env.E2E_URL ? undefined : { command: "npm run start", url: `${baseURL}/login`, reuseExistingServer: true, timeout: 120_000 },
});
