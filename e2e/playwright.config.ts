import { defineConfig, devices } from '@playwright/test';
import { WEB_PORT } from './stack.js';

export default defineConfig({
  testDir: 'tests',
  globalSetup: './global-setup.ts',
  // All tests share one database.
  workers: 1,
  forbidOnly: !!process.env['CI'],
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }],
});
