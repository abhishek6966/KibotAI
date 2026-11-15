import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  use: {
    baseURL: "http://127.0.0.1:47231",
    launchOptions: { executablePath: "/usr/local/bin/google-chrome", args: ["--no-sandbox"] },
    ...devices["Desktop Chrome"],
  },
});
