const { defineConfig, devices } = require('@playwright/test');
const fs = require('fs');

// Ensure screenshot output directory exists
['test-results/screenshots', 'test-results/videos'].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

module.exports = defineConfig({
  testDir: 'tests',
  timeout: 120_000, // 2 min per test – covers slow operations
  retries: 0, // No retries – run each test only once
  workers: 1, // Single browser session (required for shared page pattern)

  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],

  use: {
    baseURL: 'https://app4.cloudsfer.com',
    headless: false,
    slowMo: 0,
    actionTimeout: 20_000, // Sufficient for actions + screenshots
    navigationTimeout: 70_000, // Full page load including assets
    viewport: { width: 1280, height: 800 },
    screenshot: 'on',
    video: 'on',
    trace: 'on',
  },

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});