import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // Every test launches its own browser and profile, so tests share no state.
  fullyParallel: true,
  workers: 3,
  reporter: 'list',
  use: {
    trace: 'retain-on-failure',
  },
});
