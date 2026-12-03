import { defineConfig } from "@playwright/test";

const executablePath = process.env.FLEXIGRID_BROWSER_PATH;

export default defineConfig({
  testDir: "./tests",
  outputDir: ".next/ui-test-results",
  workers: 1,
  use: {
    baseURL: process.env.FLEXIGRID_DASHBOARD_URL ?? "http://127.0.0.1:3000",
    browserName: "chromium",
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1600, height: 1000 } } },
    { name: "tablet", use: { viewport: { width: 820, height: 1180 }, hasTouch: true } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
});
