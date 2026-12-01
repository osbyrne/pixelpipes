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
  ],
  webServer: [
    {
      command: "bun run preview",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
});
