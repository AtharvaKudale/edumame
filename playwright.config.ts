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
  webServer: [
    { command: "node tests/e2e/fake-video-host.mjs", url: "http://localhost:3199" },
    {
      command: `npm run start -- --port ${port}`,
      url: `http://localhost:${port}`,
      env: {
        ENABLE_LAYOUT_PREVIEW: "true",
        // The test keys of the local video server. Start it with `npm run video:start`.
        LIVEKIT_URL: "ws://localhost:7880",
        LIVEKIT_API_KEY: "devkey",
        LIVEKIT_API_SECRET: "secret",
        // The stand-in for Bunny Stream that is started above.
        BUNNY_API_URL: "http://localhost:3199",
        BUNNY_LIBRARY_ID: "1",
        BUNNY_API_KEY: "test-library-key",
        BUNNY_CDN_HOST: "http://localhost:3199",
        BUNNY_TOKEN_KEY: "test-token-key",
      },
      reuseExistingServer: false,
    },
  ],
});
