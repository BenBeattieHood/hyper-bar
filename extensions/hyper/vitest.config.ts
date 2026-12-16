import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'entrypoints/**/*.test.ts',
      'entrypoints/**/*.test.tsx',
      'demo/**/*.test.ts',
      'tests/architecture.test.ts',
      'wxt.config.test.ts',
    ],
  },
});