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
    // Each file gets fresh modules, so module-level model state cannot leak
    // between files; that is worth the half second it costs.
    isolate: true,
    benchmark: {
      // Vite's module runner turns every cross-module call into a getter, a
      // constant overhead the bundled extension does not pay. The bench is for
      // comparing runs, which that overhead does not skew.
      suppressExportGetterWarnings: true,
    },
  },
});
