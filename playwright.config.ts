import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: true,
  retries: 0,
  reporter: "list",
  use: {
    headless: true,
    launchOptions: { args: ["--no-sandbox"] },
  },
  projects: [
    {
      name: "pixelpipes",
      testMatch: "pixelpipes.spec.ts",
      use: { baseURL: "http://127.0.0.1:4173" },
    },
    {
      name: "pixelmod",
      testMatch: "pixelmod.spec.ts",
      use: { baseURL: "http://127.0.0.1:4174" },
    },
    {
      name: "pixeltree",
      testMatch: "pixeltree.spec.ts",
      use: { baseURL: "http://127.0.0.1:4175" },
    },
  ],
  webServer: [
    {
      command: "bun run --filter @pixel/pixelpipes preview",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "bun run --filter @pixel/pixelmod preview",
      url: "http://127.0.0.1:4174",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "bun run --filter @pixel/pixeltree preview",
      url: "http://127.0.0.1:4175",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
});
