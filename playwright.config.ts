import { defineConfig, devices } from "@playwright/test";

const port = 3100;

// Runs against a production build: run `npm run build` first.
// Set PLAYWRIGHT_CHANNEL=chrome to use an installed browser instead of the
// one that `npx playwright install chromium` downloads.
export default defineConfig({
  testDir: "tests/e2e",
  // One workflow drives several signed-in people, each with a browser window.
  timeout: 60_000,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_CHANNEL },
    },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: process.env.PLAYWRIGHT_CHANNEL } },
  ],
  webServer: {
    command: `npm run start -- --port ${port}`,
    url: `http://localhost:${port}`,
    env: {
      ENABLE_LAYOUT_PREVIEW: "true",
      // The test keys of the local video server. Start it with `npm run video:start`.
      LIVEKIT_URL: "ws://localhost:7880",
      LIVEKIT_API_KEY: "devkey",
      LIVEKIT_API_SECRET: "secret",
    },
    reuseExistingServer: false,
  },
});
