import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  timeout: 60_000,
  use: { baseURL: 'http://localhost:8789', channel: process.env.PLAYWRIGHT_CHANNEL },
  webServer: {
    command: 'node tests/browser/local-worker.mjs',
    url: 'http://localhost:8789/api/auth/get-session',
    timeout: 60_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
  },
});
