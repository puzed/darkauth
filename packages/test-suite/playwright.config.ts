import { defineConfig, devices } from '@playwright/test';

const reporter = process.env.PW_REPORTER || 'dot';
const artifacts = process.env.PW_ARTIFACTS || 'off';
const video = process.env.PW_VIDEO || 'off';
const outputDir = process.env.PW_OUTPUT_DIR || 'test-results';
const browserChannel = process.env.PW_BROWSER_CHANNEL;

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter,
  use: {
    trace: artifacts === 'on' ? 'retain-on-failure' : 'off',
    screenshot: artifacts === 'on' ? 'on' : 'off',
    video: video === 'on' ? 'retain-on-failure' : 'off',
    viewport: { width: 1400, height: 800 },
    colorScheme: process.env.COLOR_SCHEME === 'dark' ? 'dark' : process.env.COLOR_SCHEME === 'light' ? 'light' : undefined,
  },
  outputDir,
  projects: process.env.PW_PASSKEY_MATRIX === '1' ? [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], channel: browserChannel } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ] : [
    {
      name: browserChannel || 'chromium',
      use: { ...devices['Desktop Chrome'], channel: browserChannel, viewport: { width: 1400, height: 800 } },
    },
  ],
  globalSetup: undefined,
  globalTeardown: undefined,
});
