import { defineConfig } from 'vitest/config';

// Workspace-level tooling only; each workspace runs its own tests.
export default defineConfig({
  test: {
    include: ['scripts/**/*.test.ts'],
  },
});
