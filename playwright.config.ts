import { defineConfig } from '@playwright/test';

const PORT = 3123;

/** End-to-end tests run against the production build. */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  fullyParallel: true,
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1440, height: 860 },
    // It would download the whole game again for each test. Only `offline.spec.ts` lets it.
    serviceWorkers: 'block',
    // Replay a failure with: npx playwright show-trace test-results/<name>/trace.zip
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    timeout: 60_000,
  },
});
