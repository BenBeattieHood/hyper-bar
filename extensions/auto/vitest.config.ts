import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    // sval reads every global when it loads, and from Node 25 reading
    // `localStorage` without a backing file prints an ExperimentalWarning.
    execArgv: ['--no-experimental-webstorage'],
  },
});
